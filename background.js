/* =========================================================
   DARKSIGHT BACKGROUND SERVICE WORKER
   - DeepSeek-R1 Text Pipeline (Ollama)
   - Qwen2.5-VL Multimodal Vision Pipeline (Ollama)
   - DeclarativeNetRequest Dynamic Rulesets (uBlock Architecture)
   - Live Network Ad Request Monitor (webRequest for metrics)
   - 100% Native Tab Navigation (Zero Tab Hijacking)
   ========================================================= */

// Tab-level ad blocking metrics: tabId -> { networkAds: number, domAds: number }
const tabAdStats = new Map();

function getStatsForTab(tabId) {
    if (!tabAdStats.has(tabId)) {
        tabAdStats.set(tabId, { networkAds: 0, domAds: 0 });
    }
    return tabAdStats.get(tabId);
}

chrome.tabs.onRemoved.addListener((tabId) => {
    tabAdStats.delete(tabId);
});

/* =========================================================
/* =========================================================
   AI INFERENCE PROVIDERS: CLOUD AI & OLLAMA
   ========================================================= */

const CLOUD_ONLY_MODEL_IDS = new Set(["openai", "deepseek", "qwen", "llama"]);

function normalizeOllamaUrl(rawUrl) {
    let url = (rawUrl || "http://127.0.0.1:11434").trim().replace(/\/+$/, "");
    if (!url) url = "http://127.0.0.1:11434";
    if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
    return url;
}

function stripThinkTags(text) {
    if (!text) return "";
    return String(text)
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .replace(/<think>[\s\S]*$/gi, "")
        .trim();
}

async function getAISettings() {
    return new Promise((resolve) => {
        chrome.storage.local.get([
            "ai_provider",
            "ai_text_model",
            "ai_vision_model",
            "ollama_text_model",
            "ollama_vision_model",
            "cloud_text_model",
            "cloud_vision_model",
            "puter_auth_token",
            "ollama_url"
        ], (res) => {
            let provider = res.ai_provider || "cloud";
            // If legacy puter was selected without token, automatically route to cloud
            if (provider === "puter" && !res.puter_auth_token) {
                provider = "cloud";
            }

            let textModel = "openai";
            let visionModel = "openai";

            if (provider === "ollama") {
                const candidateText = res.ollama_text_model || res.ai_text_model || "deepseek-r1";
                const candidateVision = res.ollama_vision_model || res.ai_vision_model || "qwen2.5vl";
                textModel = CLOUD_ONLY_MODEL_IDS.has(candidateText) ? "deepseek-r1" : candidateText;
                visionModel = CLOUD_ONLY_MODEL_IDS.has(candidateVision) ? "qwen2.5vl" : candidateVision;
            } else if (provider !== "cloud") {
                textModel = res.ai_text_model || "deepseek-r1";
                visionModel = res.ai_vision_model || "qwen2.5vl";
            }

            resolve({
                provider: provider,
                // On anonymous cloud tier, lock to 'openai' to prevent HTTP 402 Payment Required
                textModel: textModel,
                visionModel: visionModel,
                puterToken: res.puter_auth_token || "",
                ollamaUrl: normalizeOllamaUrl(res.ollama_url)
            });
        });
    });
}

async function executeCloudChat(messages, model = "openai", timeoutMs = 60000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const callApi = async () => {
        return fetch("https://text.pollinations.ai/openai", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: messages,
                model: "openai",
                temperature: 0
            }),
            signal: controller.signal
        });
    };

    try {
        let response = await callApi();

        // Handle 402/429 cleanly so caller can pace retries instead of dropping explanations
        if (response.status === 402 || response.status === 429) {
            const errBody = await response.text().catch(() => "");
            const matchSec = errBody.match(/retry\s+after\s+(\d+)s/i) || errBody.match(/every\s+(\d+)\s+seconds/i);
            const waitSec = matchSec ? parseInt(matchSec[1], 10) : 15;
            if (waitSec <= 3) {
                await new Promise(r => setTimeout(r, waitSec * 1000));
                response = await callApi();
            } else {
                clearTimeout(timer);
                throw new Error(`RATE_LIMIT:${waitSec}`);
            }
        }

        clearTimeout(timer);
        if (!response.ok) {
            if (response.status === 402 || response.status === 429) {
                throw new Error("RATE_LIMIT:45");
            }
            console.warn(`[DarkSight] Cloud AI notice (HTTP ${response.status}).`);
            return "";
        }

        const data = await response.json();
        const content = data?.choices?.[0]?.message?.content || data?.text || "";
        return content;
    } catch (err) {
        clearTimeout(timer);
        if (err.message && err.message.startsWith("RATE_LIMIT:")) {
            throw err;
        }
        if (err.name === "AbortError") {
            console.warn("[DarkSight] Cloud AI request timed out");
            return "";
        }
        console.warn("[DarkSight] Cloud AI fetch error:", err.message);
        return "";
    }
}

async function executePuterChat(messages, model, authToken, timeoutMs = 90000) {
    if (!authToken) {
        // Fallback to Cloud AI if no Puter token
        return executeCloudChat(messages, "openai", timeoutMs);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch("https://api.puter.com/drivers/call", {
            method: "POST",
            headers: {
                "Content-Type": "application/json;charset=UTF-8",
                "Authorization": `Bearer ${authToken}`
            },
            body: JSON.stringify({
                interface: "puter-chat-completion",
                driver: "ai-chat",
                test_mode: false,
                method: "complete",
                args: {
                    messages: messages,
                    model: model || "gpt-4o-mini",
                    temperature: 0
                },
                auth_token: authToken
            }),
            signal: controller.signal
        });

        clearTimeout(timer);
        if (!response.ok) {
            const errText = await response.text();
            if (response.status === 401 || response.status === 403) {
                // On auth failure, automatically fallback to Cloud AI
                return executeCloudChat(messages, "openai", timeoutMs);
            }
            throw new Error(`Puter API Error (HTTP ${response.status}): ${errText.slice(0, 180)}`);
        }

        const data = await response.json();
        const content = data?.result?.message?.content || data?.message?.content || data?.text || "";
        return content;
    } catch (err) {
        clearTimeout(timer);
        if (err.name === "AbortError") {
            throw new Error(`Puter API request timed out (${timeoutMs / 1000}s)`);
        }
        throw err;
    }
}

async function fetchOllamaInstalledModels(ollamaUrl, timeoutMs = 5000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${ollamaUrl}/api/tags`, {
            method: "GET",
            signal: controller.signal
        });
        clearTimeout(timer);
        if (!res.ok) {
            const errText = await res.text().catch(() => "");
            throw new Error(`HTTP ${res.status}: ${errText.slice(0, 120)}`);
        }
        const data = await res.json();
        return Array.isArray(data.models) ? data.models.map(m => m.name || m.model).filter(Boolean) : [];
    } catch (err) {
        clearTimeout(timer);
        if (err.name === "AbortError") {
            throw new Error(`Timed out checking Ollama at ${ollamaUrl}`);
        }
        if (err.message && err.message.includes("Failed to fetch")) {
            throw new Error(`Cannot reach Ollama at ${ollamaUrl}. Ensure Ollama is installed and running (ollama serve), or switch to Cloud AI in the AI Models tab.`);
        }
        throw err;
    }
}

async function resolveOllamaModel(requestedModel, ollamaUrl, isVision = false) {
    const installed = await fetchOllamaInstalledModels(ollamaUrl);
    if (installed.length === 0) {
        const cmd = isVision ? "ollama pull qwen2.5vl" : "ollama pull deepseek-r1:1.5b";
        throw new Error(`Ollama is running at ${ollamaUrl}, but no local models are installed. Run: ${cmd}`);
    }

    const req = (requestedModel || "").trim();
    const reqLower = req.toLowerCase();
    const reqBase = reqLower.split(":")[0];

    const exact = installed.find(name => name.toLowerCase() === reqLower);
    if (exact) return exact;

    const latest = installed.find(name => name.toLowerCase() === `${reqLower}:latest`);
    if (latest) return latest;

    const prefixed = installed.find(name => name.toLowerCase().startsWith(`${reqLower}:`));
    if (prefixed) return prefixed;

    const baseMatch = installed.find(name => name.toLowerCase().split(":")[0] === reqBase);
    if (baseMatch) return baseMatch;

    if (isVision) {
        const visionFallback = installed.find(name => /(vl|llava|vision|moondream|minicpm-v|bakllava)/i.test(name));
        if (visionFallback) return visionFallback;
    } else {
        const preferredText = installed.find(name => /(deepseek-r1|mistral|llama3|qwen2\.5(?!vl)|gemma)/i.test(name));
        if (preferredText) return preferredText;
    }

    return installed[0];
}

async function executeOllama(body, ollamaUrl, timeoutMs = 120000, isVision = false) {
    const resolvedModel = await resolveOllamaModel(body.model, ollamaUrl, isVision);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const payload = {
        ...body,
        model: resolvedModel,
        stream: false,
        keep_alive: "10m",
        options: {
            temperature: 0,
            ...(body.options || {})
        }
    };

    try {
        const res = await fetch(`${ollamaUrl}/api/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        clearTimeout(timer);
        const text = await res.text();
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 150)}`);
        if (!text) throw new Error("Empty response from Ollama (possibly overloaded)");
        const data = JSON.parse(text);
        return stripThinkTags(data.response || "");
    } catch (err) {
        clearTimeout(timer);
        if (err.name === "AbortError") {
            throw new Error(`Ollama request timed out (${timeoutMs / 1000}s)`);
        }
        if (err.message && err.message.includes("Failed to fetch")) {
            throw new Error(`Cannot reach Ollama at ${ollamaUrl}. Ensure Ollama is installed and running (ollama serve), or switch to Cloud AI in the AI Models tab.`);
        }
        throw err;
    }
}

/* =========================================================
   RUNTIME MESSAGE DISPATCHER
   ========================================================= */

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "fetchLLM") {
        getAISettings().then(async (settings) => {
            try {
                let responseText = "";
                if (settings.provider === "cloud") {
                    responseText = await executeCloudChat(
                        [{ role: "user", content: request.prompt }],
                        settings.textModel,
                        120000
                    );
                } else if (settings.provider === "puter" && settings.puterToken) {
                    responseText = await executePuterChat(
                        [{ role: "user", content: request.prompt }],
                        settings.textModel,
                        settings.puterToken,
                        120000
                    );
                } else if (settings.provider === "ollama") {
                    responseText = await executeOllama(
                        {
                            model: settings.textModel,
                            prompt: request.prompt,
                            stream: false
                        },
                        settings.ollamaUrl,
                        120000
                    );
                } else {
                    // Fallback to Cloud AI
                    responseText = await executeCloudChat(
                        [{ role: "user", content: request.prompt }],
                        settings.textModel,
                        120000
                    );
                }
                sendResponse({ success: true, data: { response: responseText } });
            } catch (err) {
                if (err.message && err.message.startsWith("RATE_LIMIT:")) {
                    const sec = parseInt(err.message.split(":")[1], 10) || 45;
                    sendResponse({ success: false, rateLimited: true, retryAfterMs: sec * 1000, error: err.message });
                } else {
                    console.error("[DarkSight] Background fetchLLM error:", err);
                    sendResponse({ success: false, error: err.message });
                }
            }
        });
        return true;
    } else if (request.action === "analyzeScreenshot") {
        getAISettings().then(async (settings) => {
            if (settings.provider === "cloud") {
                try {
                    if (!request.layoutPrompt) {
                        sendResponse({ success: true, data: { response: "Category: NORMAL" } });
                        return;
                    }
                    const responseText = await executeCloudChat(
                        [{ role: "user", content: request.layoutPrompt }],
                        settings.textModel,
                        60000
                    );
                    sendResponse({ success: true, data: { response: responseText || "", usedCloudLayout: true } });
                } catch (err) {
                    if (err.message && err.message.startsWith("RATE_LIMIT:")) {
                        sendResponse({ success: false, rateLimited: true, error: err.message });
                    } else {
                        sendResponse({ success: false, error: err.message });
                    }
                }
                return;
            }

            chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "jpeg", quality: 65 }, async (dataUrl) => {
                if (chrome.runtime.lastError) {
                    sendResponse({ success: false, error: chrome.runtime.lastError.message });
                    return;
                }

                const base64Image = dataUrl.split(',')[1];

                try {
                    let responseText = "";
                    if (settings.provider === "puter" && settings.puterToken) {
                        responseText = await executePuterChat(
                            [{
                                role: "user",
                                content: [
                                    { type: "text", text: request.prompt },
                                    { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
                                ]
                            }],
                            settings.visionModel,
                            settings.puterToken,
                            120000
                        );
                    } else {
                        responseText = await executeOllama(
                            {
                                model: settings.visionModel,
                                prompt: request.prompt,
                                images: [base64Image],
                                stream: false
                            },
                            settings.ollamaUrl,
                            120000,
                            true
                        );
                    }
                    sendResponse({ success: true, data: { response: responseText } });
                } catch (err) {
                    console.error("[DarkSight] Background Vision fetch error:", err);
                    sendResponse({ success: false, error: err.message });
                }
            });
        });
        return true;
    } else if (request.action === "testAIConnection") {
        const startTime = Date.now();
        getAISettings().then(async (settings) => {
            try {
                let reply = "";
                let activeModel = settings.textModel;
                if (settings.provider === "cloud") {
                    reply = await executeCloudChat(
                        [{ role: "user", content: "Reply with 'Cloud AI connected successfully!' and nothing else." }],
                        settings.textModel,
                        25000
                    );
                } else if (settings.provider === "puter" && settings.puterToken) {
                    reply = await executePuterChat(
                        [{ role: "user", content: "Reply with the word 'Puter connected successfully!' and nothing else." }],
                        settings.textModel,
                        settings.puterToken,
                        25000
                    );
                } else {
                    activeModel = await resolveOllamaModel(settings.textModel, settings.ollamaUrl, false);
                    reply = await executeOllama(
                        {
                            model: activeModel,
                            prompt: "Reply with the word 'Ollama connected successfully!' and nothing else.",
                            stream: false,
                            think: false
                        },
                        settings.ollamaUrl,
                        90000,
                        false
                    );
                }
                const latency = Date.now() - startTime;
                if (!reply || !reply.trim()) {
                    sendResponse({
                        success: false,
                        error: "AI engine temporarily busy or rate limited. Please retry in a few moments."
                    });
                    return;
                }
                sendResponse({
                    success: true,
                    provider: settings.provider === "cloud" ? "Cloud AI" : (settings.provider === "ollama" ? "Ollama (Local)" : settings.provider),
                    model: activeModel,
                    latencyMs: latency,
                    reply: (reply || "").trim()
                });
            } catch (err) {
                sendResponse({ success: false, error: err.message });
            }
        });
        return true;
    } else if (request.action === "syncAdBlock") {
        syncAdBlockRules().then(() => {
            sendResponse({ success: true });
        }).catch(err => {
            sendResponse({ success: false, error: err.message });
        });
        return true;
    } else if (request.action === "recordBlockedAd") {
        const tabId = (sender && sender.tab && sender.tab.id) || null;
        if (tabId) {
            const stats = getStatsForTab(tabId);
            stats.domAds++;
        }
        sendResponse({ success: true });
        return true;
    } else if (request.action === "getTabAdStats") {
        const targetTabId = request.tabId;
        const stats = getStatsForTab(targetTabId);
        sendResponse({
            networkAds: stats.networkAds,
            domAds: stats.domAds,
            total: stats.networkAds + stats.domAds
        });
        return true;
    }
});

/* =========================================================
   AD BLOCKER DECLARATIVE NET REQUEST (DNR) MANAGEMENT
   ========================================================= */

async function syncAdBlockRules() {
    return new Promise((resolve) => {
        chrome.storage.local.get(["adblock_enabled", "adblock_disabled_sites"], async (res) => {
            const adblockEnabled = res.adblock_enabled !== false;
            const disabledSites = res.adblock_disabled_sites || [];

            try {
                const ubolRulesets = [
                    "ublock-filters",
                    "easylist",
                    "easyprivacy",
                    "pgl",
                    "ublock-badware",
                    "urlhaus-full",
                    "ruleset_adblock"
                ];

                if (chrome.declarativeNetRequest && chrome.declarativeNetRequest.updateEnabledRulesets) {
                    await chrome.declarativeNetRequest.updateEnabledRulesets({
                        enableRulesetIds: adblockEnabled ? ubolRulesets : [],
                        disableRulesetIds: adblockEnabled ? [] : ubolRulesets
                    });
                }

                if (chrome.declarativeNetRequest && chrome.declarativeNetRequest.getDynamicRules) {
                    const existingDynamicRules = await chrome.declarativeNetRequest.getDynamicRules();
                    const existingIds = existingDynamicRules.map(r => r.id);

                    const newRules = (adblockEnabled && disabledSites.length > 0) ? disabledSites.map((site, index) => ({
                        id: 90000 + index,
                        priority: 100,
                        action: { type: "allowAllRequests" },
                        condition: {
                            initiatorDomains: [site],
                            resourceTypes: ["main_frame", "sub_frame"]
                        }
                    })) : [];

                    await chrome.declarativeNetRequest.updateDynamicRules({
                        removeRuleIds: existingIds,
                        addRules: newRules
                    });
                }
                resolve();
            } catch (e) {
                console.error("[DarkSight] Failed to sync AdBlock DNR rules:", e);
                resolve();
            }
        });
    });
}

chrome.runtime.onInstalled.addListener(() => {
    syncAdBlockRules();
});

chrome.runtime.onStartup.addListener(() => {
    syncAdBlockRules();
});

/* =========================================================
   LIVE NETWORK AD TRAFFIC MONITOR (webRequest)
   Counts ads blocked by declarative rules in real-time
   ========================================================= */

const AD_URL_REGEX = /doubleclick|googlesyndication|googleadservices|taboola|outbrain|adnxs|criteo|amazon-adsystem|popads|popcash|adsterra|propellerads|exoclick|trafficjunky|highcpmgate|toprevenuegate|deloplen|whomeue|realsrv|tsyndicate|onclickperformance|exdynsrv|hilltopads|clickadu|juicyads|ero-advertising|adxad|twinrdsyndication|etahub|twistys|chaturbate|bongacams|stripchat|livejasmin|popmyads|yllix|exosrv|adbull/i;

if (chrome.webRequest && chrome.webRequest.onBeforeRequest) {
    chrome.webRequest.onBeforeRequest.addListener(
        (details) => {
            if (details.tabId > 0) {
                chrome.storage.local.get(["adblock_enabled"], (res) => {
                    if (res.adblock_enabled === false) return;

                    if (AD_URL_REGEX.test(details.url)) {
                        const stats = getStatsForTab(details.tabId);
                        stats.networkAds++;
                    }
                });
            }
        },
        { urls: ["<all_urls>"] }
    );
}
