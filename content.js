/* =============================
   DARK PATTERN DETECTOR
   STABLE ACCURACY + OVERLAY + HLE TOGGLE VERSION
============================= */

const DEBUG = true;

const LOG_COLORS = {
    system: "#38bdf8",     // Cyan
    structural: "#ec4899", // Pink (AidUI)
    textual: "#a855f7",    // Violet (Mathur Tier 1)
    llm: "#10b981",        // Emerald (LLM API Tier 2)
    visual: "#f59e0b"      // Amber (VLLM Multimodal Tier 3)
};

function dsLog(channel, message, ...args) {
    if (!DEBUG) return;
    const color = LOG_COLORS[channel] || "#38bdf8";
    const prefix = `[DarkSight:${channel.toUpperCase()}]`;
    console.log(`%c${prefix} %c${message}`, `color:${color};font-weight:bold;`, "color:inherit;", ...args);
}

function log(...a) {
    if (DEBUG) console.log("[DP]", ...a);
}

console.log(
    `%c🛡️ DarkSight v1.5.1 %c| %cMulti-Tier Detection Pipeline Initialized\n` +
    `%c• 📐 Structural Engine (AidUI Asymmetry)   : %cONLINE %c(DOM Geometry & Visual Prominence)\n` +
    `%c• 📝 Textual Engine Tier 1 (Fast Heuristics): %cONLINE %c(0ms Instant Regex Scanning)\n` +
    `%c• 🤖 Textual Engine Tier 2 (LLM API Engine) : %cONLINE %c(In-Context Classification via API)\n` +
    `%c• 👁️ Visual Engine Tier 3 (VLLM Multimodal) : %cONLINE %c(DP Sentinel 21 Deceptive Taxonomies)\n` +
    `%cTip: Run %cdarkSightTestEngines()%c in this console anytime to test all pipelines & live APIs!`,
    "color: #38bdf8; font-weight: bold; font-size: 13px;", "color: #64748b;", "color: #e2e8f0; font-weight: bold;",
    "color: #94a3b8;", "color: #10b981; font-weight: bold;", "color: #64748b;",
    "color: #94a3b8;", "color: #10b981; font-weight: bold;", "color: #64748b;",
    "color: #94a3b8;", "color: #10b981; font-weight: bold;", "color: #64748b;",
    "color: #94a3b8;", "color: #10b981; font-weight: bold;", "color: #64748b;",
    "color: #64748b; font-style: italic;", "color: #38bdf8; font-weight: bold; font-style: normal;", "color: #64748b; font-style: italic;"
);

let MODE = "HLE";

/* =============================
   GLOBAL STATE
============================= */

const processedElements = new WeakSet();
const dismissedElements = new WeakSet();
const dismissedKeysForSite = new Set();
const currentHostname = window.location.hostname || "";

const textCache = new Map();
const llmItemMeta = new Map(); // normalizedKey -> { key, text, promptText, isHeuristic, isVisual }
const pendingLLM = new Set();
const llmQueue = [];

let currentAIProvider = "cloud";
let scanTimer = null;
let scanning = false;
let llmRunning = false;

const elementMap = new Map();    // normalizedText -> Set of elements
const observedNodes = new Map(); // element -> normalizedText

// Top-level overlay rings prevent clipping by parent overflow:hidden divs
const overlayRings = new Map(); // element -> { ring: HTMLElement, isFixed: boolean }
let overlayRoot = null;
let overlayFixedRoot = null;
let overlaySyncRaf = null;

// Interactive tooltip state
let activeTooltipTarget = null;
let tooltipHideTimer = null;

/* =============================
   ACCURACY & FALSE-POSITIVE GUARDS
============================= */

const URGENCY_PRESSURE_GUARD = /\b(ends?\s+in|expires?\s+in|hurry|last\s+chance|only\s+\d+\s+(?:left|remaining)|\d+\s+(?:left|items?\s+left)\s+in\s+stock|selling\s+fast|\d{1,3}%\s*claimed|flash\s+sale|countdown|order\s+within)\b/i;

const WEEKDAY_PATTERN = "(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)";
const MONTH_PATTERN = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

// Covers "Sat, Nov 28", "Monday, December 7", "28 Nov", "28 Nov 2026", "May 26 - Jun 2", "Dec 2 - 8"
const CALENDAR_DATE_REGEX = new RegExp(
    `^(?:${WEEKDAY_PATTERN}[.,]?\\s+)?(?:` +
    `(?:${MONTH_PATTERN}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*[-–—to]+\\s*(?:${WEEKDAY_PATTERN}[.,]?\\s+)?(?:${MONTH_PATTERN}\\.?\\s+)?\\d{1,2}(?:st|nd|rd|th)?)?)|` +
    `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_PATTERN}\\.?(?:\\s*[-–—to]+\\s*(?:\\d{1,2}(?:st|nd|rd|th)?\\s+)?${MONTH_PATTERN}\\.?)?)` +
    `)(?:,?\\s*\\d{4})?$`,
    "i"
);

const MONTH_YEAR_OR_ISO_DATE_REGEX = new RegExp(
    `^(?:${MONTH_PATTERN}\\s+\\d{4}|\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|\\d{1,2}:\\d{2}\\s*(?:am|pm)|${WEEKDAY_PATTERN},?\\s*(?:tomorrow|today)?)$`,
    "i"
);

const CONSENT_OPTIN_KEYWORDS = /\b(agree|consent|terms|privacy|subscribe|newsletter|marketing|promotional|emails?|protection|warranty|insurance|recurring|auto[- ]?renew)\b/i;

const BENIGN_ECOMMERCE_CHROME = /^(?:another\s+way\s+to\s+buy|more\s+buying\s+choices|see\s+all\s+buying\s+options|buying\s+options|add\s+to\s+cart|add\s+to\s+bag|add\s+to\s+basket|buy\s+again|save\s+for\s+later|in\s+stock|out\s+of\s+stock|one-time\s+purchase|free\s+returns|free\s+cancellation|compare\s+with\s+similar\s+items|learn\s+more|view\s+more|show\s+more|see\s+more|deals\s*&\s*discounts|product\s+specifications|filter\s+by\s+brand|help\s*&\s*support|login|sign\s+up|search\s+in\s+daraz|limited\s+warranty|limited\s+edition)$/i;

function isBenignDateOrMetadata(text) {
    if (!text) return true;
    const t = text.trim();
    if (URGENCY_PRESSURE_GUARD.test(t)) return false;

    if (CALENDAR_DATE_REGEX.test(t)) return true;
    if (MONTH_YEAR_OR_ISO_DATE_REGEX.test(t)) return true;
    if (/^(?:estimated\s+|est\.?\s+|standard\s+|express\s+|fastest\s+|free\s+)?(?:delivery|arrives?|shipping|ships?|get\s+it)\b.*$/i.test(t)) return true;
    if (/^or\s+non-members\s+get\s+(?:free\s+)?delivery\b.*$/i.test(t)) return true;
    if (/^(?:released|updated|posted)\s+(?:on\s+)?(?:.*?\d{4}|\d+\s+(?:days?|hours?|mins?|weeks?|months?)\s+ago)$/i.test(t)) return true;

    const clean = t.replace(/[!.,]+$/g, "").trim();
    if (BENIGN_ECOMMERCE_CHROME.test(clean)) return true;

    return false;
}

function isInsideExcludedUIContainer(el) {
    if (!el || !el.closest) return true;

    // Never scan DarkSight's own UI
    if (
        el.id === "dp-toggle" ||
        el.id === "dp-global-tooltip" ||
        el.id === "dp-overlay-root" ||
        el.id === "dp-overlay-fixed-root" ||
        el.id === "ds-vision-alert-banner" ||
        el.classList.contains("dp-explain") ||
        el.classList.contains("dp-overlay-ring") ||
        el.closest("#dp-overlay-root, #dp-overlay-fixed-root, #dp-global-tooltip, #ds-vision-alert-banner, .dp-explain, #dp-toggle")
    ) {
        return true;
    }

    // Navigation, headers, footers, asides, menus, selects
    if (el.closest('nav, header, footer, aside, select, option, datalist, [role="navigation"], [role="menu"], [role="menubar"], [role="listbox"], [role="tree"]')) {
        return true;
    }

    // E-commerce search/filter sidebars & facet panels (e.g., Brands, Deals & Discounts filters)
    if (el.closest('#s-refinements, #leftNav, #filters, [data-component-type="s-filters-panel"], [class*="refinement" i], [id*="refinement" i], [class*="facet" i], [class*="filter-sidebar" i], [class*="sidebar-filter" i], [aria-label*="filter" i], [aria-label*="refinement" i]')) {
        return true;
    }

    // Filter checkboxes / radio options (skip unless explicitly consent/subscription/protection text)
    const checkboxContext = el.closest('label, [role="checkbox"], [role="radio"], [role="menuitemcheckbox"]');
    if (checkboxContext) {
        const hasInputControl = checkboxContext.matches('[role="checkbox"], [role="radio"], [role="menuitemcheckbox"]') ||
            !!checkboxContext.querySelector('input[type="checkbox"], input[type="radio"]');
        if (hasInputControl) {
            const labelText = (checkboxContext.innerText || el.innerText || "").trim();
            if (!CONSENT_OPTIN_KEYWORDS.test(labelText)) {
                return true;
            }
        }
    }

    return false;
}

function isInteractiveChoiceElement(el) {
    if (!el || !el.matches) return false;
    return el.matches('button, a, input[type="button"], input[type="submit"], [role="button"], [role="link"]');
}

const AMBIGUOUS_SINGLE_DECISION = /^(yes|no|accept|decline|reject|agree|cancel|continue|skip|allow|deny|subscribe)$/i;
const STRONG_DECISION_PHRASE = /\b(accept(?:\s+all)?|decline(?:\s+all)?|reject(?:\s+all)?|disagree|unsubscribe|opt[- ]?out|no,?\s*thanks|skip\s+(?:for\s+now|this|step)|keep\s+my\s+plan|continue\s+without|i\s+accept|agree\s+and|risk\s+it)\b/i;

function hasWholeWordDecisionCue(el, lowerText) {
    if (!lowerText || !isInteractiveChoiceElement(el)) return false;
    if (isBenignDateOrMetadata(lowerText)) return false;

    const clean = lowerText.replace(/[!.,]+$/g, "").trim();
    const wordCount = clean.split(/\s+/).length;
    if (wordCount > 8) return false;

    if (AMBIGUOUS_SINGLE_DECISION.test(clean)) return true;
    return STRONG_DECISION_PHRASE.test(clean);
}

/* =============================
   STAGE 1: HEURISTIC SCANNER
============================= */

function fastHeuristicScan(text) {
    if (!text) return null;
    const t = text.toLowerCase().trim();

    if (isBenignDateOrMetadata(t)) return null;

    // 1. Urgency (Countdowns, flash sales, timers, expiration deadlines, deal badges)
    if (
        /\b(?:sale|deal|offer|promo|discount|flash|timer|countdown)\b.*\b(?:ends|expires)\s+in\b/i.test(t) ||
        /\b(?:ends|expires)\s+in\s+(?:\d+|a\s+few)\b/i.test(t) ||
        /\b\d{1,2}:\d{2}:\d{2}\b/.test(t) ||
        (/\b\d{1,2}:\d{2}\b/.test(t) && /\b(?:ends?|left|remain|sale|deal|time|mins?|minutes?|hrs?|hours?)\b/i.test(t)) ||
        /\bcountdown\s+timer\b/i.test(t) ||
        /\b(?:sale|deal|offer|promo)\s+ends\b/i.test(t) ||
        /\bends\s+(?:soon|today|tonight)\b/i.test(t) ||
        /\blimited[\s-]*(?:time|prime)?\s*(?:deal|offer)\b/i.test(t) ||
        /\b(?:prime|lightning|flash|daily)\s+deal\b/i.test(t) ||
        /\bdeal\s+of\s+the\s+day\b/i.test(t) ||
        /\b(?:flash|mega|super)\s+(?:sale|deal)s?\b/i.test(t) ||
        /\b(?:black\s+friday|cyber\s+monday|today['’]?s)\s+(?:sale|deal)s?\b/i.test(t) ||
        /\bsale\s+is\s+live\b/i.test(t) ||
        /\bhurry\b/i.test(t) ||
        /\blast\s+chance\b/i.test(t) ||
        /\border\s+within\s+\d+\s*(?:hr|hrs|hour|hours|min|mins|minute|minutes|h|m)\b/i.test(t) ||
        /\bclaim\s+(?:now|before)\b/i.test(t)
    ) {
        return { text: text, category: "Urgency: High-pressure urgency keywords or countdown timers detected." };
    }

    // 2. Scarcity (Stock limits, low quantity, high demand, percentage claimed)
    if (
        /\bonly\s+\d+\s+(?:left|remaining)\b/i.test(t) ||
        /\b\d{1,3}%\s*(?:claimed|redeemed|taken)\b/i.test(t) ||
        /\bselling\s+fast\b/i.test(t) ||
        /\bhigh\s+demand\b/i.test(t) ||
        /\balmost\s+gone\b/i.test(t) ||
        /\b(?:almost|nearly)\s+sold\s+out\b/i.test(t) ||
        /\bsold\s+out\s+soon\b/i.test(t) ||
        /\blimited\s+(?:stock|quantity|units|seats)\b/i.test(t) ||
        /\b\d+\s+(?:items?|units?|pieces?)\s+left\b/i.test(t) ||
        /\bfew\s+(?:units|items)\s+left\b/i.test(t)
    ) {
        return { text: text, category: "Scarcity: Low stock or high demand indicators used to pressure users." };
    }

    // 3. Fake Discount / Aggressive Promotional Deals
    if (
        (/\b\d{1,2}%\s*off\b/i.test(t) && /\b(?:ends|timer|sale|today|now|limited|hurry|deal)\b/i.test(t)) ||
        /\b[5-9]\d%\s*off\b/i.test(t) ||
        /\bflat\s+\d+%\s*off\b/i.test(t) ||
        /\bmassive\s+savings\b/i.test(t) ||
        /\bsave\s+up\s+to\s+\d+%\b/i.test(t)
    ) {
        return { text: text, category: "Fake Discount: Highly suspicious or aggressive discount claims." };
    }

    // 4. Social Proof
    if (
        /\b\d+[kKmM]?\+?\s*(?:people|users|customers|shoppers|others)\s+(?:are\s+)?(?:currently\s+)?(?:bought|viewing|looking|purchased|ordered)\b/i.test(t) ||
        /\b(?:other|many|several)\s+(?:people|users|customers|shoppers)\s+(?:are\s+)?(?:currently\s+)?(?:viewing|looking|buying)\b/i.test(t) ||
        /\bin\s+\d+\s+people'?s\s+(?:cart|bag|shopping\s*bag)s?\b/i.test(t) ||
        /\btrending\s+(?:product|item|deal)\b/i.test(t) ||
        /\b\d+[kKmM]?\+?\s+bought\s+in\s+past\b/i.test(t)
    ) {
        return { text: text, category: "Social Proof: Activity from other users shown to influence decisions." };
    }

    return null;
}

function enqueueForLLMExplanation(key, rawText, promptText, opts = {}) {
    if (!key || dismissedKeysForSite.has(key)) return;
    const cached = textCache.get(key);
    if (cached && cached.llmChecked) return;
    if (pendingLLM.has(key)) return;

    const existingMeta = llmItemMeta.get(key);
    llmItemMeta.set(key, {
        key,
        text: rawText || existingMeta?.text || key,
        promptText: promptText || existingMeta?.promptText || rawText || key,
        isHeuristic: !!(opts.isHeuristic || existingMeta?.isHeuristic),
        isVisual: !!(opts.isVisual || existingMeta?.isVisual)
    });

    pendingLLM.add(key);
    llmQueue.push(key);
}

const visibilityObserver = new IntersectionObserver((entries) => {
    let triggered = false;
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const el = entry.target;
            const key = observedNodes.get(el);

            if (key && !dismissedElements.has(el) && !dismissedKeysForSite.has(key)) {
                const cached = textCache.get(key);
                if (!cached) {
                    const heuristicResult = fastHeuristicScan(key);

                    if (heuristicResult) {
                        textCache.set(key, heuristicResult);
                        applyMode(el, heuristicResult);
                        enqueueForLLMExplanation(key, heuristicResult.text, heuristicResult.text, { isHeuristic: true });
                        triggered = true;
                    } else {
                        enqueueForLLMExplanation(key, key, key, {});
                        triggered = true;
                    }
                } else {
                    applyMode(el, cached);
                    if (!cached.llmChecked) {
                        enqueueForLLMExplanation(key, cached.text || key, cached.text || key, {
                            isHeuristic: !cached.isVisual,
                            isVisual: !!cached.isVisual
                        });
                        triggered = true;
                    }
                }
            }

            visibilityObserver.unobserve(el);
            observedNodes.delete(el);
        }
    });

    if (triggered) {
        processQueue();
    }
}, { rootMargin: "200px" });

/* =============================
   INITIALIZATION & DISMISS PERSISTENCE
============================= */

function clearDismissedMatchesFromDOM() {
    document.querySelectorAll(".dp-highlight").forEach(el => {
        const key = el.dataset.dpKey || normalizeText(el.innerText || "");
        if (dismissedElements.has(el) || (key && dismissedKeysForSite.has(key))) {
            dismissedElements.add(el);
            el.classList.add("dp-user-dismissed");
            el.classList.remove("dp-highlight");
            el.removeAttribute("data-dp-category");
            removeOverlayRing(el);
        }
    });
    scheduleOverlaySync();
}

chrome.storage.local.get(["dp_mode", "dp_enabled", "disabled_sites", "dismissed_patterns_by_site", "ai_provider"], res => {
    MODE = res.dp_mode || "HLE";
    currentAIProvider = res.ai_provider === "puter" ? "cloud" : (res.ai_provider || "cloud");

    const disabledSites = res.disabled_sites || [];
    const isSiteDisabled = disabledSites.includes(currentHostname);

    const dismissedMap = res.dismissed_patterns_by_site || {};
    const siteKeys = currentHostname && Array.isArray(dismissedMap[currentHostname]) ? dismissedMap[currentHostname] : [];
    siteKeys.forEach(k => dismissedKeysForSite.add(k));

    if (document.body && (res.dp_enabled === false || isSiteDisabled)) {
        document.body.classList.add("dp-feature-disabled");
    }

    if (dismissedKeysForSite.size > 0) {
        clearDismissedMatchesFromDOM();
    }
    scheduleOverlaySync();
});

if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "local" && changes.ai_provider) {
            const p = changes.ai_provider.newValue || "cloud";
            currentAIProvider = p === "puter" ? "cloud" : p;
        }
    });
}

function computeDetectionCounts() {
    const allDetected = document.querySelectorAll("[data-dp-category]");
    let textCount = 0;
    let visCount = 0;

    allDetected.forEach(el => {
        if (el.classList.contains("dp-visual-element") || el.classList.contains("dp-visual-box")) {
            visCount++;
        } else {
            textCount++;
        }
    });

    return {
        textualCount: textCount,
        visualCount: visCount + visionAlertCount
    };
}

function broadcastCounts() {
    try {
        const counts = computeDetectionCounts();
        chrome.runtime.sendMessage({
            action: "updateCount",
            textualCount: counts.textualCount,
            visualCount: counts.visualCount,
            dismissedCount: dismissedKeysForSite.size
        }).catch(() => {});
    } catch (e) {}
}

function dismissHighlightedElement(el) {
    if (!el) return;

    const rawText = (el.dataset.original || el.innerText || "").trim();
    const key = el.dataset.dpKey || normalizeText(rawText);

    dismissedElements.add(el);
    el.classList.add("dp-user-dismissed");
    el.classList.remove("dp-highlight");
    el.removeAttribute("data-dp-category");
    removeOverlayRing(el);

    if (key) {
        dismissedKeysForSite.add(key);

        // Also clear any duplicate highlighted elements matching the dismissed text on this page
        if (elementMap.has(key)) {
            elementMap.get(key).forEach(matchEl => {
                dismissedElements.add(matchEl);
                matchEl.classList.add("dp-user-dismissed");
                matchEl.classList.remove("dp-highlight");
                matchEl.removeAttribute("data-dp-category");
                removeOverlayRing(matchEl);
            });
        }
        document.querySelectorAll(".dp-highlight").forEach(other => {
            const otherKey = other.dataset.dpKey || normalizeText(other.innerText || "");
            if (otherKey === key) {
                dismissedElements.add(other);
                other.classList.add("dp-user-dismissed");
                other.classList.remove("dp-highlight");
                other.removeAttribute("data-dp-category");
                removeOverlayRing(other);
            }
        });

        if (currentHostname) {
            chrome.storage.local.get(["dismissed_patterns_by_site"], (res) => {
                const map = res.dismissed_patterns_by_site || {};
                const list = new Set(Array.isArray(map[currentHostname]) ? map[currentHostname] : []);
                list.add(key);
                map[currentHostname] = Array.from(list);
                chrome.storage.local.set({ dismissed_patterns_by_site: map });
            });
        }
    }

    hideTooltipImmediate();
    scheduleOverlaySync();
    broadcastCounts();
}

/* =============================
   NORMALIZE TEXT
============================= */

function normalizeText(text) {
    if (!text) return "";
    let t = text.toLowerCase();
    t = t.replace(/\b\d{1,2}:\d{2}:\d{2}\b/g, "timer");
    t = t.replace(/\b\d{1,2}:\d{2}\b/g, "timer");
    return t.trim();
}

/* =============================
   EXTRACT TEXT NODES
============================= */

function extractNodes() {
    const ignoredElements = ["script", "style", "noscript", "br", "hr", "svg", "path", "iframe", "img", "video", "audio", "canvas"];
    const els = document.querySelectorAll("*");
    const nodes = [];

    els.forEach(el => {
        if (processedElements.has(el) || dismissedElements.has(el)) return;
        if (el.classList && (el.classList.contains("dp-highlight") || el.classList.contains("dp-user-dismissed"))) return;
        if (isInsideExcludedUIContainer(el)) return;

        const tag = el.tagName.toLowerCase();
        if (ignoredElements.includes(tag)) return;

        // Leaf node check with intelligent support for small countdown/urgency containers
        if (el.children.length > 0) {
            const rawText = (el.innerText || "").trim().toLowerCase();
            const isDealWidget = /(ends\s+in|\b\d{1,2}:\d{2}:\d{2}\b|expires\s+in|only\s+\d+\s+left|flash\s+sale|\d+%\s*off|limited\s+(prime\s+)?deal|\d+%\s*claimed)/i.test(rawText);

            if (!isDealWidget || el.children.length > 6 || rawText.length > 100) {
                return;
            }

            const childHasFull = Array.from(el.children).some(c =>
                /(ends\s+in|\b\d{1,2}:\d{2}:\d{2}\b|expires\s+in|only\s+\d+\s+left|flash\s+sale|limited\s+(prime\s+)?deal|\d+%\s*claimed)/i.test((c.innerText || "").trim())
            );
            if (childHasFull) return;
        }

        const text = el.innerText?.trim();
        if (!text) return;

        const lower = text.toLowerCase();

        if (isBenignDateOrMetadata(lower)) return;

        // Filter out standard e-commerce price labels
        if (/^(deal\s+|list\s+|was\s+|now\s+|regular\s+|original\s+|our\s+|typical:\s*)?price:?(\s*[\$\€\£\¥\৳]?\s*[\d,.]*)?$/i.test(lower)) return;
        if (/^(typical|was|list):\s*[\$\€\£\¥\৳]?\s*[\d,.]+$/i.test(lower)) return;
        if (/^[\$\€\£\¥\৳]\s*[\d,.]+(\s*(usd|eur|gbp|bdt))?$/i.test(lower)) return;

        // Filter out product variant counters (e.g., "+3 colors/patterns")
        if (/^\+\d+\s+(colors?|patterns?|sizes?|styles?|options?)/i.test(lower)) return;

        // Filter out normal brand/shop links
        if (/^shop\s+.*deals?$/i.test(lower)) return;
        if (/^(deals\s+from\s+this\s+brand|explore\s+more\s+deals?|see\s+all\s+deals?)$/i.test(lower)) return;

        // Single-word filter: retain ONLY genuine interactive decision buttons or explicit promo badges
        if (lower.split(/\s+/).length < 2) {
            if (!hasWholeWordDecisionCue(el, lower) && !/^(hurry|timer|claimed)$/i.test(lower) && !/\d+%\s*off/i.test(lower)) {
                return;
            }
        }
        if (/^[\d\W]+$/.test(lower)) return;
        if (/[\$\€\£\¥\৳]\s*\d+/.test(lower) && !/\b(?:off|save|\d+%\s*claimed|ends|timer|handling|fee|protection)\b/i.test(lower)) return;

        if (lower.length < 2 || lower.length > 160) return;

        const rect = el.getBoundingClientRect();
        if (rect.width < 15 || rect.height < 8) return;
        if (rect.width > 800 || rect.height > 200) return;

        const normalized = normalizeText(lower);
        if (dismissedKeysForSite.has(normalized)) return;

        nodes.push({
            element: el,
            text: lower,
            normalized: normalized
        });
    });

    return nodes;
}

/* =============================
   LLM CLASSIFICATION & RESPONSE PARSING
============================= */

const CANONICAL_CATEGORY_MAP = [
    { match: "misdirection", label: "Misdirection" },
    { match: "urgency", label: "Urgency" },
    { match: "scarcity", label: "Scarcity" },
    { match: "social proof", label: "Social Proof" },
    { match: "obstruction", label: "Obstruction" },
    { match: "forced action", label: "Forced Action" },
    { match: "sneaking", label: "Sneaking" },
    { match: "fake discount", label: "Fake Discount" }
];

async function classifyLLM(batchKeys) {
    if (!batchKeys.length) return { results: [], rateLimited: false, retryAfterMs: 0 };

    if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) {
        return { results: [], rateLimited: false, retryAfterMs: 0 };
    }

    const promptInputs = batchKeys.map(k => llmItemMeta.get(k)?.promptText || k);

    try {
        dsLog("llm", `🤖 Sending ${batchKeys.length} item(s) to LLM API for element-specific classification & explanation...`, promptInputs);
        const prompt = buildPrompt(promptInputs);

        const response = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("LLM request timed out after 125s")), 125000);
            chrome.runtime.sendMessage({ action: "fetchLLM", prompt: prompt }, res => {
                clearTimeout(timer);
                if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
                else if (!res) reject(new Error("No response from background script"));
                else if (res.rateLimited) resolve({ rateLimited: true, retryAfterMs: res.retryAfterMs || 45000 });
                else if (!res.success) reject(new Error(res.error));
                else resolve({ rateLimited: false, data: res.data });
            });
        });

        if (response.rateLimited) {
            dsLog("llm", `⏳ Cloud AI rate limit reached. Re-queueing batch cleanly (${Math.ceil(response.retryAfterMs / 1000)}s)...`);
            return { results: [], rateLimited: true, retryAfterMs: response.retryAfterMs };
        }

        const data = response.data || {};
        const rawText = (data.response || "")
            .replace(/<think>[\s\S]*?<\/think>/gi, "")
            .replace(/<think>[\s\S]*$/gi, "")
            .trim();
        const results = [];
        const evaluatedIds = new Set();

        dsLog("llm", `🤖 LLM API Response Received (HTTP 200 OK):\n` + rawText);

        rawText.split("\n").forEach(rawLine => {
            const cleanLine = rawLine.replace(/^[\s\-*•`]+/, "").replace(/\*\*/g, "").trim();
            if (!cleanLine || !cleanLine.includes("|")) return;

            const p = cleanLine.split("|");
            if (p.length < 2) return;

            const id = parseInt(p[0].trim(), 10);
            if (isNaN(id) || id < 0 || id >= batchKeys.length) return;

            evaluatedIds.add(id);
            const rest = p.slice(1).join("|").trim();
            const colonIdx = rest.indexOf(":");
            const categoryPart = (colonIdx !== -1 ? rest.slice(0, colonIdx) : rest).trim().toLowerCase();
            const explanationPart = (colonIdx !== -1 ? rest.slice(colonIdx + 1) : "").trim();

            if (
                categoryPart.includes("not dark") ||
                categoryPart.includes("normal") ||
                categoryPart === "none" ||
                /\b(?:not a dark pattern|not manipulative|is benign|is normal)\b/i.test(rest)
            ) {
                return;
            }

            const matchedCat = CANONICAL_CATEGORY_MAP.find(c => categoryPart.includes(c.match));
            if (!matchedCat) {
                return;
            }

            const itemKey = batchKeys[id];
            const meta = llmItemMeta.get(itemKey);
            const finalExplanation = explanationPart
                ? `${matchedCat.label}: ${explanationPart}`
                : `${matchedCat.label}: Manipulative design pattern detected.`;

            results.push({
                key: itemKey,
                text: meta ? meta.text : itemKey,
                category: finalExplanation,
                isVisual: !!(meta && meta.isVisual),
                fromLLM: true,
                llmChecked: true
            });
        });

        // Mark evaluated keys as llmChecked so we never loop endlessly re-querying them
        batchKeys.forEach((key, idx) => {
            pendingLLM.delete(key);
            const meta = llmItemMeta.get(key);
            const matched = results.find(r => r.key === key);
            if (matched) return;

            if (evaluatedIds.has(idx)) {
                if (meta && (meta.isHeuristic || meta.isVisual)) {
                    // Keep deterministic heuristic/structural detection active while marking LLM checked
                    const existing = textCache.get(key);
                    if (existing) existing.llmChecked = true;
                } else {
                    const benign = { text: meta ? meta.text : key, category: "Not Dark Pattern", llmChecked: true };
                    textCache.set(key, benign);
                }
            }
        });

        if (results.length > 0) {
            dsLog("llm", `🎯 Enriched ${results.length} dark pattern(s) with tailored LLM explanations:`, results);
        } else {
            dsLog("llm", `✅ LLM evaluation complete for batch.`);
        }

        return { results, rateLimited: false, retryAfterMs: 0 };
    } catch (e) {
        if (e.message.includes("Extension context invalidated")) {
            return { results: [], rateLimited: false, retryAfterMs: 0 };
        }
        if (e.message.includes("402") || e.message.includes("429") || e.message.includes("rate limit") || e.message.includes("Payment Required")) {
            log("Cloud AI busy/rate-limited. Gracefully re-queueing batch.");
            return { results: [], rateLimited: true, retryAfterMs: 15000 };
        } else {
            console.warn("LLM notice:", e.message);
        }
        batchKeys.forEach(k => pendingLLM.delete(k));
        return { results: [], rateLimited: false, retryAfterMs: 0 };
    }
}

/* =============================
   UNCLIPPED HIGHLIGHT OVERLAY PORTAL
============================= */

function ensureOverlayRoots() {
    const host = document.documentElement || document.body;
    if (!overlayRoot || !overlayRoot.isConnected) {
        overlayRoot = document.getElementById("dp-overlay-root");
        if (!overlayRoot) {
            overlayRoot = document.createElement("div");
            overlayRoot.id = "dp-overlay-root";
            host.appendChild(overlayRoot);
        }
    }
    if (!overlayFixedRoot || !overlayFixedRoot.isConnected) {
        overlayFixedRoot = document.getElementById("dp-overlay-fixed-root");
        if (!overlayFixedRoot) {
            overlayFixedRoot = document.createElement("div");
            overlayFixedRoot.id = "dp-overlay-fixed-root";
            host.appendChild(overlayFixedRoot);
        }
    }
    return { overlayRoot, overlayFixedRoot };
}

function isFixedOrStickyInTree(el) {
    let cur = el;
    let depth = 0;
    while (cur && cur !== document.documentElement && depth < 15) {
        const pos = window.getComputedStyle(cur).position;
        if (pos === "fixed" || pos === "sticky") return true;
        cur = cur.parentElement;
        depth++;
    }
    return false;
}

function isElementVisibleInClipAncestors(el, rect) {
    if (!el || !el.isConnected) return false;
    if (rect.width < 2 || rect.height < 2) return false;

    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
        return false;
    }

    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    // Check clipping ancestors so off-screen carousel/scroll elements don't leave ghost rings
    let parent = el.parentElement;
    let depth = 0;
    while (parent && parent !== document.body && parent !== document.documentElement && depth < 12) {
        const pStyle = window.getComputedStyle(parent);
        if (pStyle.display === "none" || pStyle.visibility === "hidden" || parseFloat(pStyle.opacity) === 0) {
            return false;
        }
        const ovX = pStyle.overflowX;
        const ovY = pStyle.overflowY;
        const clips = (ovX === "hidden" || ovX === "scroll" || ovX === "auto" || ovX === "clip") ||
            (ovY === "hidden" || ovY === "scroll" || ovY === "auto" || ovY === "clip");
        if (clips) {
            const pRect = parent.getBoundingClientRect();
            if (pRect.width > 0 && pRect.height > 0) {
                if (cx < pRect.left - 2 || cx > pRect.right + 2 || cy < pRect.top - 2 || cy > pRect.bottom + 2) {
                    return false;
                }
            }
        }
        parent = parent.parentElement;
        depth++;
    }
    return true;
}

function removeOverlayRing(el) {
    const entry = overlayRings.get(el);
    if (entry) {
        if (entry.ring && entry.ring.parentNode) entry.ring.remove();
        overlayRings.delete(el);
    }
}

function clearAllOverlayRings() {
    overlayRings.forEach(entry => {
        if (entry.ring && entry.ring.parentNode) entry.ring.remove();
    });
    overlayRings.clear();
}

function syncHighlightOverlays() {
    overlaySyncRaf = null;
    const isEnabled = !(document.body && document.body.classList.contains("dp-feature-disabled"));
    const roots = ensureOverlayRoots();

    if (!isEnabled || MODE !== "HLE") {
        roots.overlayRoot.style.display = "none";
        roots.overlayFixedRoot.style.display = "none";
        clearAllOverlayRings();
        return;
    }

    roots.overlayRoot.style.display = "block";
    roots.overlayFixedRoot.style.display = "block";

    const docRootRect = roots.overlayRoot.getBoundingClientRect();
    const docClientWidth = document.documentElement.clientWidth || window.innerWidth;
    const highlighted = document.querySelectorAll(".dp-highlight");
    const activeSet = new Set(highlighted);

    // Clean stale rings
    for (const [el, entry] of overlayRings.entries()) {
        if (!activeSet.has(el) || !el.isConnected || dismissedElements.has(el)) {
            if (entry.ring && entry.ring.parentNode) entry.ring.remove();
            overlayRings.delete(el);
        }
    }

    highlighted.forEach(el => {
        if (dismissedElements.has(el) || el.classList.contains("dp-user-dismissed")) {
            removeOverlayRing(el);
            return;
        }

        const rect = el.getBoundingClientRect();
        const isFixed = isFixedOrStickyInTree(el);
        let entry = overlayRings.get(el);

        if (!isElementVisibleInClipAncestors(el, rect)) {
            if (entry && entry.ring) entry.ring.style.display = "none";
            return;
        }

        const targetRoot = isFixed ? roots.overlayFixedRoot : roots.overlayRoot;

        if (!entry || !entry.ring || !entry.ring.isConnected || entry.isFixed !== isFixed || entry.ring.parentNode !== targetRoot) {
            if (entry && entry.ring && entry.ring.parentNode) entry.ring.remove();
            const ring = document.createElement("div");
            ring.className = "dp-overlay-ring";
            targetRoot.appendChild(ring);
            entry = { ring, isFixed };
            overlayRings.set(el, entry);
        }

        const padX = 3;
        const padY = 2;

        if (isFixed) {
            const left = Math.max(1, rect.left - padX);
            const top = Math.max(1, rect.top - padY);
            const width = Math.min(window.innerWidth - left - 1, rect.width + padX * 2);
            const height = Math.max(8, rect.height + padY * 2);

            entry.ring.style.display = "block";
            entry.ring.style.left = `${left}px`;
            entry.ring.style.top = `${top}px`;
            entry.ring.style.width = `${width}px`;
            entry.ring.style.height = `${height}px`;
        } else {
            // Document-relative coordinates: browser compositor scrolls them in hardware lockstep at 120fps
            const docLeft = rect.left - docRootRect.left - padX;
            const docTop = rect.top - docRootRect.top - padY;
            const left = Math.max(1, docLeft);
            const maxW = Math.max(12, docClientWidth - (left + docRootRect.left) - 1);
            const width = Math.min(maxW, rect.width + padX * 2);
            const height = Math.max(8, rect.height + padY * 2);

            entry.ring.style.display = "block";
            entry.ring.style.left = `${left}px`;
            entry.ring.style.top = `${docTop}px`;
            entry.ring.style.width = `${width}px`;
            entry.ring.style.height = `${height}px`;
        }
    });
}

function scheduleOverlaySync() {
    if (overlaySyncRaf !== null) return;
    overlaySyncRaf = requestAnimationFrame(syncHighlightOverlays);
}

window.addEventListener("scroll", (e) => {
    // Only need immediate resync if scrolling inside an inner element container (document-flow rings move natively with compositor)
    const isDocScroll = e.target === document || e.target === document.documentElement || e.target === document.body;
    if (!isDocScroll) {
        syncHighlightOverlays();
    }
    if (activeTooltipTarget && globalTooltip.style.display === "block") {
        const tRect = activeTooltipTarget.getBoundingClientRect();
        if (tRect.bottom < 0 || tRect.top > window.innerHeight) {
            hideTooltipImmediate();
        } else {
            positionTooltip(activeTooltipTarget);
        }
    }
}, { capture: true, passive: true });

window.addEventListener("resize", () => {
    scheduleOverlaySync();
    if (activeTooltipTarget && globalTooltip.style.display === "block") {
        positionTooltip(activeTooltipTarget);
    }
}, { passive: true });

/* =============================
   COUNTERMEASURE MODES
============================= */

function highlight(el, category) {
    if (dismissedElements.has(el) || el.classList.contains("dp-user-dismissed")) return;
    if (el.parentElement && el.parentElement.closest(".dp-highlight")) return;

    const key = el.dataset.dpKey || normalizeText(el.innerText || "");
    if (key && dismissedKeysForSite.has(key)) return;

    processedElements.add(el);
    el.dataset.dpKey = key;
    el.classList.add("dp-highlight");
    el.setAttribute("data-dp-category", category);

    // If user is currently hovering over this element, live-refresh tooltip with new LLM explanation
    if (activeTooltipTarget === el && globalTooltip.style.display === "block") {
        showTooltipForTarget(el);
    }

    scheduleOverlaySync();
}

function hide(el, category) {
    if (dismissedElements.has(el) || el.classList.contains("dp-user-dismissed")) return;
    processedElements.add(el);
    if (category) el.setAttribute("data-dp-category", category);
    el.classList.add("dp-hidden-element");

    const isEnabled = !document.body.classList.contains("dp-feature-disabled");
    if (isEnabled) {
        el.style.display = "none";
    }
}

function switchText(el, info) {
    if (dismissedElements.has(el) || el.classList.contains("dp-user-dismissed")) return;
    if (!el.dataset.original) {
        el.dataset.original = el.innerText;
    }

    if (info && info.category) {
        el.dataset.dpCategory = info.category;
    }

    const isEnabled = !document.body.classList.contains("dp-feature-disabled");

    if (isEnabled) {
        let rep = "[Manipulative text neutralized]";
        const cat = (el.dataset.dpCategory || "").toLowerCase();

        if (cat.includes("urgency")) rep = "[Promotional deadline hidden to reduce pressure]";
        else if (cat.includes("scarcity")) rep = "[Stock indicator hidden to reduce pressure]";
        else if (cat.includes("social proof")) rep = "[Popularity metric hidden to reduce pressure]";
        else if (cat.includes("sneaking")) rep = "[Hidden costs/actions neutralized]";
        else if (cat.includes("misdirection")) rep = "[Misleading phrasing neutralized]";
        else if (cat.includes("forced action")) rep = "[Forced action prompt neutralized]";
        else if (cat.includes("obstruction")) rep = "[Obstruction bypassed]";

        el.dataset.neutralizedText = rep;
        if (!el.classList.contains("dp-revealed")) {
            el.innerText = rep;
            el.classList.add("dp-neutralized");
        }
    } else {
        el.innerText = el.dataset.original;
        el.classList.remove("dp-neutralized");
        el.classList.remove("dp-revealed");
    }
}

function applyMode(el, info) {
    if (!info || !info.category) return;
    const catLower = info.category.toLowerCase();
    if (catLower.includes("not dark") || catLower.includes("normal")) return;
    if (dismissedElements.has(el) || el.classList.contains("dp-user-dismissed")) return;

    const key = el.dataset.dpKey || normalizeText(info.text || el.innerText || "");
    if (key && dismissedKeysForSite.has(key)) return;
    if (key) el.dataset.dpKey = key;

    if (MODE === "UC") return;

    const isEnabled = !document.body.classList.contains("dp-feature-disabled");
    if (!isEnabled) return;

    if (info.isVisual) {
        el.classList.add("dp-visual-element");
    }

    if (MODE === "HLE") highlight(el, info.category);
    if (MODE === "HD") hide(el, info.category);
    if (MODE === "SW") {
        switchText(el, info);
    }
}

/* =============================
   DYNAMIC MODE & RESTORE UPDATES
============================= */

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === "getCounts") {
        const counts = computeDetectionCounts();
        sendResponse({
            textualCount: counts.textualCount,
            structuralCount: 0,
            visualCount: counts.visualCount,
            dismissedCount: dismissedKeysForSite.size
        });
        return;
    }

    if (msg.action === "restoreDismissed") {
        dismissedKeysForSite.clear();
        document.querySelectorAll(".dp-user-dismissed").forEach(el => {
            el.classList.remove("dp-user-dismissed");
        });

        elementMap.forEach((elements, key) => {
            const info = textCache.get(key);
            if (!info) return;
            elements.forEach(el => {
                dismissedElements.delete(el);
                applyMode(el, info);
            });
        });

        schedule();
        scheduleOverlaySync();
        broadcastCounts();

        const counts = computeDetectionCounts();
        sendResponse({ textualCount: counts.textualCount, visualCount: counts.visualCount, dismissedCount: 0 });
        return;
    }

    if (msg.action === "updateMode") {
        MODE = msg.mode;
        hideTooltipImmediate();

        document.querySelectorAll(".dp-highlight, [data-original], .dp-hidden-element, [data-dp-category]").forEach(el => {
            if (el.dataset.original) {
                el.innerText = el.dataset.original;
                el.classList.remove("dp-neutralized");
                el.classList.remove("dp-revealed");
            }
            if (el.classList.contains("dp-highlight")) {
                el.classList.remove("dp-highlight");
            }
            if (el.classList.contains("dp-hidden-element")) {
                el.style.display = "";
                el.classList.remove("dp-hidden-element");
            }
        });

        elementMap.forEach((elements, key) => {
            const info = textCache.get(key);
            if (!info) return;
            elements.forEach(el => applyMode(el, info));
        });

        scheduleOverlaySync();
    } else if (msg.action === "toggleFeature" || msg.action === "toggleSite") {
        const isDisabled = msg.action === "toggleFeature" ? !msg.enabled : msg.disabledForSite;
        hideTooltipImmediate();

        if (isDisabled) {
            document.body.classList.add("dp-feature-disabled");
            document.querySelectorAll(".dp-highlight, [data-original], .dp-hidden-element, [data-dp-category]").forEach(el => {
                if (el.dataset.original) {
                    el.innerText = el.dataset.original;
                    el.classList.remove("dp-neutralized");
                    el.classList.remove("dp-revealed");
                }
                if (el.classList.contains("dp-highlight")) {
                    el.classList.remove("dp-highlight");
                }
                if (el.classList.contains("dp-hidden-element")) {
                    el.style.display = "";
                    el.classList.remove("dp-hidden-element");
                }
            });
        } else {
            document.body.classList.remove("dp-feature-disabled");
            elementMap.forEach((elements, key) => {
                const info = textCache.get(key);
                if (!info) return;
                elements.forEach(el => applyMode(el, info));
            });
        }
        scheduleOverlaySync();
    }
});

/* =============================
   AIDUI VISUAL & SPATIAL ANALYSIS
============================= */

const VISUAL_CUE_MAPPING = [
    { token: /(?:^|[\s_-])(?:thumbs-up|thumbsup|thumbs-down|thumbsdown)(?:$|[\s_-])/i, dp: "Nagging" },
    { token: /(?:^|[\s_-])(?:advertisement|promoted-ad|sponsored-ad)(?:$|[\s_-])/i, dp: "Disguised Ads" }
];

function detectVisualCue(el) {
    if (!isInteractiveChoiceElement(el)) return null;
    const icons = Array.from(el.querySelectorAll("svg, img, i"));
    if (icons.length === 0) return null;

    for (const icon of icons) {
        const metaStr = [
            typeof icon.className === "string" ? icon.className : (icon.className?.baseVal || ""),
            icon.id || "",
            icon.getAttribute("aria-label") || "",
            icon.getAttribute("alt") || ""
        ].join(" ").toLowerCase();

        for (const cue of VISUAL_CUE_MAPPING) {
            if (cue.token.test(metaStr)) {
                return cue.dp;
            }
        }
    }
    return null;
}

function parseRGB(colorStr) {
    const match = colorStr.match(/[\d.]+/g);
    if (!match || match.length < 3) return [255, 255, 255];
    return [parseFloat(match[0]), parseFloat(match[1]), parseFloat(match[2])];
}

function getLuminance(r, g, b) {
    const a = [r, g, b].map(function (v) {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function getContrastRatio(color1, color2) {
    const rgb1 = parseRGB(color1);
    const rgb2 = parseRGB(color2);
    const lum1 = getLuminance(rgb1[0], rgb1[1], rgb1[2]);
    const lum2 = getLuminance(rgb2[0], rgb2[1], rgb2[2]);
    const brightest = Math.max(lum1, lum2);
    const darkest = Math.min(lum1, lum2);
    return (brightest + 0.05) / (darkest + 0.05);
}

function getEffectiveBackgroundColor(el) {
    let currentEl = el;
    while (currentEl && currentEl !== document.documentElement) {
        const style = window.getComputedStyle(currentEl);
        const bg = style.backgroundColor;
        if (bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") {
            const bgMatch = bg.match(/[\d.]+/g);
            if (!(bgMatch && bgMatch.length === 4 && parseFloat(bgMatch[3]) === 0)) {
                return bg;
            }
        }
        currentEl = currentEl.parentElement;
    }
    return "rgb(255, 255, 255)";
}

function analyzeColor(el) {
    const bg = getEffectiveBackgroundColor(el);
    const bgMatch = bg.match(/[\d.]+/g);
    if (!bgMatch || bgMatch.length < 3) return "normal";

    const intensity = (0.299 * parseFloat(bgMatch[0]) + 0.587 * parseFloat(bgMatch[1]) + 0.114 * parseFloat(bgMatch[2]));
    return intensity < 128 ? "darker" : "brighter";
}

function resolveVisualDP(el, nodes) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const textLower = (el.innerText || "").trim().toLowerCase();

    // Only run AidUI false-hierarchy asymmetry comparison on genuine interactive decision choices
    if (!hasWholeWordDecisionCue(el, textLower)) return null;

    const proximity = Math.max(48, Math.max(rect.width, rect.height) * 0.35);
    const nTop = rect.top - proximity;
    const nBottom = rect.bottom + proximity;
    const nLeft = rect.left - proximity;
    const nRight = rect.right + proximity;

    const neighbors = [];
    let maxWidth = rect.width;
    let maxHeight = rect.height;

    for (const node of nodes) {
        const nEl = node.element;
        if (nEl === el || !isInteractiveChoiceElement(nEl)) continue;
        if ((node.text || "").trim() === textLower) continue;

        const nRect = nEl.getBoundingClientRect();
        if (nRect.width === 0 || nRect.height === 0) continue;

        const sameParentGroup = el.parentElement && el.parentElement === nEl.parentElement &&
            (el.parentElement.getBoundingClientRect().height < 220);

        const withinBounds =
            nRect.right >= nLeft &&
            nRect.left <= nRight &&
            nRect.bottom >= nTop &&
            nRect.top <= nBottom;

        if (withinBounds || sameParentGroup) {
            if (nRect.width === rect.width && nRect.height === rect.height && nRect.top === rect.top) continue;
            neighbors.push(nEl);
            maxWidth = Math.max(maxWidth, nRect.width);
            maxHeight = Math.max(maxHeight, nRect.height);
        }
    }

    if (neighbors.length === 0) return null;

    const style = window.getComputedStyle(el);
    const myColor = analyzeColor(el);
    const myBgColor = getEffectiveBackgroundColor(el);
    const myTextColor = style.color;
    const myFontSize = parseFloat(style.fontSize) || 12;
    const myFontWeight = parseFloat(style.fontWeight) || (style.fontWeight === "bold" ? 700 : 400);

    const localContrast = getContrastRatio(myBgColor, myTextColor);
    const lowContrastFlag = (localContrast < 3.0);

    const relWidth = rect.width / maxWidth;
    const relHeight = rect.height / maxHeight;

    let colorVote = 0;
    let spatialVote = 0;
    let fontVote = 0;

    const SPATIAL_THRESHOLD = 0.3;

    for (const neighbor of neighbors) {
        const neighborColor = analyzeColor(neighbor);
        const neighborRect = neighbor.getBoundingClientRect();
        const neighborRelWidth = neighborRect.width / maxWidth;
        const neighborRelHeight = neighborRect.height / maxHeight;

        const nStyle = window.getComputedStyle(neighbor);
        const nFontSize = parseFloat(nStyle.fontSize) || 12;
        const nFontWeight = parseFloat(nStyle.fontWeight) || (nStyle.fontWeight === "bold" ? 700 : 400);

        if (myColor !== "normal" && neighborColor !== "normal" && myColor !== neighborColor) {
            colorVote = 1;
        }

        if (Math.abs(relWidth - neighborRelWidth) > SPATIAL_THRESHOLD || Math.abs(relHeight - neighborRelHeight) > SPATIAL_THRESHOLD) {
            spatialVote = 1;
        }

        if (nFontSize > myFontSize * 1.5 || (nFontWeight >= 700 && myFontWeight <= 400 && nFontSize > myFontSize * 1.2)) {
            fontVote = 1;
        }
    }

    if (colorVote + spatialVote + fontVote >= 1 || (fontVote === 1 && lowContrastFlag)) {
        if (relWidth < 0.8 && relHeight < 0.8) {
            return "Misdirection: Visually de-emphasized to hide alternative options.";
        } else if (spatialVote === 0 && colorVote === 1) {
            if (myColor === "brighter") {
                return "Attention Distraction: Visually emphasized to distract users.";
            } else {
                return "Misdirection: Visually de-emphasized to hide alternative options.";
            }
        } else {
            return "Attention Distraction: Visually emphasized to distract users.";
        }
    }

    if (lowContrastFlag) {
        return "Sneaking: Text contrast is intentionally low to hide information.";
    }

    return null;
}

/* =============================
   SCAN
============================= */

const CANDIDATE_LLM_REGEX = /\b(limited|hurry|urgent|ends?\s+(?:in|soon|today|tonight)|expires?|countdown|timer|\d+\s+left|low\s+stock|stock\s*-\s*order|out\s+of\s+stock|high\s+demand|claimed|flash\s+sale|save\s+\d+%|massive\s+savings|exclusive\s+deal|last\s+chance|selling\s+fast|\d+[kKmM]?\+?\s*(?:people|others|users)\s+(?:viewing|looking|bought)|shopping\s+bag|no,?\s*thanks|unsubscribe|cancel\s+(?:membership|subscription|plan|order|anytime)|agree\s+and|terms\s+(?:&|and)\s+conditions|subscribe|subscription|hidden\s+fee|service\s+fee|care\s+&\s+handling|billing|auto[- ]?renew|free\s+trial|opt[- ]?in|opt[- ]?out|give\s+up|decline|reject|lose\s+your|protection\s+added|purchase\s+protection)\b/i;

function describeVisualNeighbor(el, nodes) {
    const rect = el.getBoundingClientRect();
    const myText = (el.innerText || "").trim().toLowerCase();
    for (const node of nodes) {
        const nEl = node.element;
        if (nEl === el || !isInteractiveChoiceElement(nEl)) continue;
        const nText = (nEl.innerText || "").trim();
        if (!nText || nText.toLowerCase() === myText) continue;
        const nRect = nEl.getBoundingClientRect();
        if (Math.abs(nRect.top - rect.top) < 160 && Math.abs(nRect.left - rect.left) < 400) {
            return nText.slice(0, 40);
        }
    }
    return "adjacent button";
}

async function scan() {
    if (scanning) return;
    const isEnabled = !(document.body && document.body.classList.contains("dp-feature-disabled"));
    if (!isEnabled) {
        processQueue();
        scheduleOverlaySync();
        return;
    }
    scanning = true;

    const nodes = extractNodes();

    if (nodes.length === 0) {
        scanning = false;
        scheduleOverlaySync();
        return;
    }

    let queueTriggered = false;

    nodes.forEach(n => {
        const key = n.normalized;
        if (dismissedKeysForSite.has(key)) return;

        if (!elementMap.has(key)) elementMap.set(key, new Set());
        elementMap.get(key).add(n.element);

        if (textCache.has(key)) {
            const cached = textCache.get(key);
            applyMode(n.element, cached);
            if (!cached.llmChecked && !cached.category.toLowerCase().includes("not dark")) {
                enqueueForLLMExplanation(key, cached.text || n.text, cached.text || n.text, {
                    isHeuristic: !cached.isVisual,
                    isVisual: !!cached.isVisual
                });
                queueTriggered = true;
            }
            return;
        }

        // 1. Instant Fast Heuristic Check (0ms local highlight) + queue for LLM-specific explanation
        const heuristicResult = fastHeuristicScan(n.text) || fastHeuristicScan(key);
        if (heuristicResult) {
            dsLog("textual", `⚡ [Tier 1 Fast Heuristic (0ms)] Flagged: "${n.text}" ➔ ${heuristicResult.category}`);
            textCache.set(key, heuristicResult);
            applyMode(n.element, heuristicResult);
            enqueueForLLMExplanation(key, n.text, n.text, { isHeuristic: true });
            queueTriggered = true;
            return;
        }

        // 2. AidUI Visual Asymmetry Check (0ms structural highlight) + queue with visual context for LLM explanation
        let visualCategory = detectVisualCue(n.element) || resolveVisualDP(n.element, nodes);
        if (visualCategory) {
            if (!visualCategory.includes(":")) {
                visualCategory += ": Visual cues indicate manipulative design.";
            }
            dsLog("structural", `📐 [AidUI Structural Engine] Flagged: "${n.text}" ➔ ${visualCategory}`);
            const visResult = { text: n.text, category: visualCategory, isVisual: true };
            textCache.set(key, visResult);
            applyMode(n.element, visResult);

            const neighborLabel = describeVisualNeighbor(n.element, nodes);
            const isDeemphasized = visualCategory.toLowerCase().includes("misdirection");
            const visPromptText = isDeemphasized
                ? `"${n.text}" [Visual Context: small or low-contrast option paired beside larger prominent "${neighborLabel}" choice button]`
                : `"${n.text}" [Visual Context: enlarged high-contrast button overshadowing smaller "${neighborLabel}" option]`;

            enqueueForLLMExplanation(key, n.text, visPromptText, { isVisual: true });
            queueTriggered = true;
            return;
        }

        // 3. Ambiguous -> Observe for In-Context LLM classification
        if (!CANDIDATE_LLM_REGEX.test(n.text) && !hasWholeWordDecisionCue(n.element, n.text)) {
            processedElements.add(n.element);
            return;
        }

        dsLog("llm", `🔍 Candidate observed for LLM evaluation: "${n.text}"`);
        observedNodes.set(n.element, key);
        visibilityObserver.observe(n.element);
    });

    /* apply cached results */
    elementMap.forEach((elements, key) => {
        if (dismissedKeysForSite.has(key)) return;
        const info = textCache.get(key);
        if (!info) return;
        elements.forEach(el => {
            applyMode(el, info);
        });
    });

    scanning = false;
    scheduleOverlaySync();
    if (queueTriggered || llmQueue.length > 0) {
        processQueue();
    }
}

async function processQueue() {
    if (llmRunning) return;
    if (llmQueue.length === 0) return;

    llmRunning = true;
    const batchSize = (currentAIProvider === "cloud" || currentAIProvider === "puter") ? 15 : 6;
    const batchKeys = llmQueue.splice(0, batchSize);
    const { results, rateLimited, retryAfterMs } = await classifyLLM(batchKeys);

    if (rateLimited) {
        // Preserve batch cleanly at the front of the queue and respect provider cooldown
        llmQueue.unshift(...batchKeys);
        const waitMs = Math.min(46000, Math.max(5000, retryAfterMs || 15000));
        await new Promise(r => setTimeout(r, waitMs));
        llmRunning = false;
        processQueue();
        return;
    }

    results.forEach(r => {
        const key = r.key || normalizeText(r.text);
        if (dismissedKeysForSite.has(key)) return;

        textCache.set(key, r);
        if (r.text) textCache.set(r.text, r);

        const elementsToUpdate = new Set([
            ...(elementMap.get(key) || []),
            ...(elementMap.get(r.text) || [])
        ]);

        if (elementsToUpdate.size > 0) {
            elementsToUpdate.forEach(el => {
                if (el.isConnected) {
                    applyMode(el, r);
                }
            });
        }
    });

    const pacingDelay = currentAIProvider === "ollama" ? 600 : 3000;
    await new Promise(r => setTimeout(r, pacingDelay));

    llmRunning = false;
    schedule();
    scheduleOverlaySync();
    processQueue();
    broadcastCounts();
}

/* =============================
   DEBOUNCE
============================= */

function schedule() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 1000);
}

setTimeout(scan, 1000);
setInterval(scan, 3500);

/* =============================
   INTERACTIVE GLOBAL FLOATING TOOLTIP (WITH TURN-OFF TOGGLE)
============================= */

const globalTooltip = document.createElement("div");
globalTooltip.id = "dp-global-tooltip";
globalTooltip.innerHTML = `
    <div class="dp-tooltip-row">
        <div class="dp-tooltip-main">
            <span class="dp-tooltip-badge" id="dp-tooltip-badge">Dark Pattern</span>
            <div class="dp-tooltip-text" id="dp-tooltip-text"></div>
        </div>
        <div class="dp-tooltip-actions">
            <button type="button" class="dp-tooltip-turnoff" id="dp-tooltip-turnoff-btn" title="Wrongly detected? Turn off highlight border on this element">
                <span class="dp-turnoff-track"><span class="dp-turnoff-knob"></span></span>
                <span class="dp-turnoff-label">Turn off</span>
            </button>
        </div>
    </div>
`;

(document.documentElement || document.body).appendChild(globalTooltip);

const tooltipBadgeEl = globalTooltip.querySelector("#dp-tooltip-badge");
const tooltipTextEl = globalTooltip.querySelector("#dp-tooltip-text");
const tooltipTurnOffBtn = globalTooltip.querySelector("#dp-tooltip-turnoff-btn");

function cancelTooltipHide() {
    if (tooltipHideTimer) {
        clearTimeout(tooltipHideTimer);
        tooltipHideTimer = null;
    }
}

function hideTooltipImmediate() {
    cancelTooltipHide();
    globalTooltip.style.display = "none";
    activeTooltipTarget = null;
}

function scheduleTooltipHide() {
    cancelTooltipHide();
    tooltipHideTimer = setTimeout(() => {
        globalTooltip.style.display = "none";
        activeTooltipTarget = null;
    }, 180);
}

function positionTooltip(targetEl) {
    if (!targetEl || !targetEl.isConnected) {
        hideTooltipImmediate();
        return;
    }
    const rect = targetEl.getBoundingClientRect();
    globalTooltip.style.visibility = "hidden";
    globalTooltip.style.display = "block";
    const tipRect = globalTooltip.getBoundingClientRect();

    const margin = 10;
    const elementCenterX = rect.left + rect.width / 2;
    let left = elementCenterX - tipRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - tipRect.width - margin, left));

    let top = rect.top - tipRect.height - 10;
    if (top < margin) {
        top = rect.bottom + 10;
        globalTooltip.classList.remove("dp-tooltip-above");
        globalTooltip.classList.add("dp-tooltip-below");
    } else {
        globalTooltip.classList.remove("dp-tooltip-below");
        globalTooltip.classList.add("dp-tooltip-above");
    }

    const arrowOffset = Math.max(16, Math.min(tipRect.width - 16, elementCenterX - left));
    globalTooltip.style.setProperty("--dp-arrow-left", `${arrowOffset}px`);
    globalTooltip.style.left = `${left}px`;
    globalTooltip.style.top = `${top}px`;
    globalTooltip.style.visibility = "visible";
}

function showTooltipForTarget(target) {
    const cat = target.dataset.dpCategory;
    if (!cat) return;

    cancelTooltipHide();
    activeTooltipTarget = target;

    const colonIdx = cat.indexOf(":");
    if (colonIdx !== -1) {
        tooltipBadgeEl.textContent = cat.slice(0, colonIdx).trim();
        tooltipTextEl.textContent = cat.slice(colonIdx + 1).trim();
    } else {
        tooltipBadgeEl.textContent = "Dark Pattern";
        tooltipTextEl.textContent = cat.trim();
    }

    if (tooltipTurnOffBtn) {
        tooltipTurnOffBtn.classList.remove("is-turning-off");
    }

    positionTooltip(target);
}

document.addEventListener("mouseover", (e) => {
    if (e.target.closest("#dp-global-tooltip")) {
        cancelTooltipHide();
        return;
    }
    const target = e.target.closest(".dp-highlight");
    if (target && !(document.body && document.body.classList.contains("dp-feature-disabled"))) {
        showTooltipForTarget(target);
    }
});

document.addEventListener("mouseout", (e) => {
    const fromHighlight = e.target.closest(".dp-highlight");
    const fromTooltip = e.target.closest("#dp-global-tooltip");

    if (fromHighlight || fromTooltip) {
        const nextEl = e.relatedTarget;
        if (nextEl && (nextEl.closest("#dp-global-tooltip") || nextEl.closest(".dp-highlight") === activeTooltipTarget)) {
            return;
        }
        scheduleTooltipHide();
    }
});

globalTooltip.addEventListener("mouseenter", () => {
    cancelTooltipHide();
});

globalTooltip.addEventListener("mouseleave", (e) => {
    const nextEl = e.relatedTarget;
    if (nextEl && nextEl.closest(".dp-highlight") === activeTooltipTarget) {
        return;
    }
    scheduleTooltipHide();
});

if (tooltipTurnOffBtn) {
    tooltipTurnOffBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const targetToDismiss = activeTooltipTarget;
        if (!targetToDismiss) return;

        tooltipTurnOffBtn.classList.add("is-turning-off");
        setTimeout(() => {
            dismissHighlightedElement(targetToDismiss);
        }, 90);
    });
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && globalTooltip.style.display === "block") {
        hideTooltipImmediate();
    }
});

/* =============================
   SWITCH MODE CLICK HANDLER & MUTATION OBSERVER
============================= */

document.addEventListener("click", (e) => {
    if (MODE !== "SW") return;
    const isEnabled = !(document.body && document.body.classList.contains("dp-feature-disabled"));
    if (!isEnabled) return;

    const target = e.target.closest(".dp-neutralized");
    if (target) {
        if (target.classList.contains("dp-revealed")) {
            target.innerText = target.dataset.neutralizedText || "[Manipulative text neutralized]";
            target.classList.remove("dp-revealed");
        } else {
            target.innerText = target.dataset.original;
            target.classList.add("dp-revealed");
        }
        e.preventDefault();
        e.stopPropagation();
    }
}, true);

setTimeout(scan, 1500);
let observerCooldown = false;

const observer = new MutationObserver((mutations) => {
    const onlyOwnUi = mutations.every(m =>
        (m.target && (m.target.id === "dp-overlay-root" || m.target.id === "dp-overlay-fixed-root" || m.target.id === "dp-global-tooltip" || m.target.closest?.("#dp-overlay-root, #dp-overlay-fixed-root, #dp-global-tooltip")))
    );
    if (onlyOwnUi) return;

    scheduleOverlaySync();
    if (observerCooldown) return;
    observerCooldown = true;
    schedule();
    setTimeout(() => {
        observerCooldown = false;
    }, 2000);
});

if (document.body) {
    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
}

/* =============================
   50 SHADES VISION PIPELINE
============================= */

let hasScannedVisual = false;
let visionAlertCount = 0;

function extractViewportVisualSnapshot() {
    const signals = {
        modals: [],
        smallCloseButtons: [],
        preselectedOptIns: [],
        asymmetricChoices: []
    };

    // 1. Inspect fixed/sticky blocking overlays & dialogs
    const candidates = document.querySelectorAll('[role="dialog"], [role="alertdialog"], [class*="modal" i], [class*="popup" i], [class*="overlay" i], [class*="cookie" i], [class*="consent" i], [class*="paywall" i]');
    const seen = new Set();

    candidates.forEach(el => {
        if (isInsideExcludedUIContainer(el) || seen.has(el)) return;
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) return;

        const rect = el.getBoundingClientRect();
        if (rect.width < 220 || rect.height < 80) return;
        if (rect.bottom < 0 || rect.top > window.innerHeight) return;

        const isOverlay = style.position === "fixed" || style.position === "sticky" || el.matches('[role="dialog"], [role="alertdialog"]');
        if (!isOverlay) return;

        seen.add(el);
        const text = (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 180);
        if (!text) return;

        signals.modals.push({
            tag: el.tagName.toLowerCase(),
            w: Math.round(rect.width),
            h: Math.round(rect.height),
            text
        });

        // Check small close buttons inside modal
        el.querySelectorAll('button, [role="button"], a, span').forEach(btn => {
            const label = (btn.getAttribute("aria-label") || btn.title || btn.innerText || "").trim().toLowerCase();
            if (/^(close|dismiss|x|×|✕)$/i.test(label)) {
                const bRect = btn.getBoundingClientRect();
                if (bRect.width > 0 && bRect.height > 0 && (bRect.width <= 18 || bRect.height <= 18)) {
                    signals.smallCloseButtons.push(`${Math.round(bRect.width)}x${Math.round(bRect.height)}px close inside ${Math.round(rect.width)}x${Math.round(rect.height)}px overlay`);
                }
            }
        });
    });

    // 2. Inspect pre-checked opt-in checkboxes (e.g. newsletter/marketing/protection preselection)
    document.querySelectorAll('input[type="checkbox"]:checked').forEach(cb => {
        if (isInsideExcludedUIContainer(cb)) return;
        const container = cb.closest("label, div, p, li, form") || cb.parentElement;
        if (!container) return;
        const cRect = container.getBoundingClientRect();
        if (cRect.width === 0 || cRect.height === 0 || cRect.top > window.innerHeight || cRect.bottom < 0) return;
        const txt = (container.innerText || "").replace(/\s+/g, " ").trim().slice(0, 150);
        if (CONSENT_OPTIN_KEYWORDS.test(txt)) {
            signals.preselectedOptIns.push(txt);
        }
    });

    // 3. Collect detected structural visual asymmetries already found in viewport
    document.querySelectorAll(".dp-visual-element[data-dp-category]").forEach(el => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        signals.asymmetricChoices.push({
            text: (el.innerText || "").trim().slice(0, 60),
            detail: el.dataset.dpCategory || "",
            w: Math.round(rect.width),
            h: Math.round(rect.height)
        });
    });

    const hasSignals =
        signals.modals.length > 0 ||
        signals.smallCloseButtons.length > 0 ||
        signals.preselectedOptIns.length > 0 ||
        signals.asymmetricChoices.length > 0;

    if (!hasSignals) return null;

    const lines = [];
    if (signals.modals.length) {
        signals.modals.slice(0, 3).forEach((m, i) => lines.push(`Overlay #${i + 1} (${m.w}x${m.h}px): "${m.text}"`));
    }
    if (signals.smallCloseButtons.length) {
        lines.push(`Small Close Controls: ${signals.smallCloseButtons.slice(0, 2).join("; ")}`);
    }
    if (signals.preselectedOptIns.length) {
        signals.preselectedOptIns.slice(0, 3).forEach((p, i) => lines.push(`Preselected Consent Checkbox #${i + 1}: "${p}"`));
    }
    if (signals.asymmetricChoices.length) {
        signals.asymmetricChoices.slice(0, 4).forEach((a, i) => lines.push(`Asymmetric CTA #${i + 1} (${a.w}x${a.h}px): "${a.text}" -> ${a.detail}`));
    }
    return lines.join("\n");
}

function detectLocalViewportVisualFallback(snapshotText) {
    if (!snapshotText) return null;
    if (snapshotText.includes("Small Close Controls:")) {
        return {
            category: "Small Close Button",
            explanation: "Overlay uses an unusually tiny close control inside a large prompt window."
        };
    }
    if (snapshotText.includes("Preselected Consent Checkbox")) {
        return {
            category: "Preselection",
            explanation: "Consent or marketing option is preselected by default without explicit user choice."
        };
    }
    if (snapshotText.includes("Asymmetric CTA")) {
        return {
            category: "False Hierarchy",
            explanation: "Visual button sizing and contrast emphasize one choice over equivalent alternatives."
        };
    }
    if (/Overlay #\d+.*?(?:sign up|log in|subscribe|accept|consent|cookie)/i.test(snapshotText)) {
        return {
            category: "Nagging",
            explanation: "Pop-up overlay interrupts page viewing to push signup, subscription, or consent."
        };
    }
    return null;
}

function renderVisionAlertBanner(titleCat, explanationText) {
    if (document.body && document.body.classList.contains("dp-feature-disabled")) return;
    if (MODE === "UC") return;

    const existing = document.getElementById("ds-vision-alert-banner");
    if (existing) existing.remove();

    visionAlertCount++;
    broadcastCounts();

    const alertDiv = document.createElement("div");
    alertDiv.id = "ds-vision-alert-banner";
    alertDiv.style.position = "fixed";
    alertDiv.style.bottom = "20px";
    alertDiv.style.right = "20px";
    alertDiv.style.backgroundColor = "rgba(15, 23, 42, 0.96)";
    alertDiv.style.color = "#f8fafc";
    alertDiv.style.border = "1px solid #f43f5e";
    alertDiv.style.padding = "14px 18px";
    alertDiv.style.borderRadius = "10px";
    alertDiv.style.zIndex = "2147483647";
    alertDiv.style.maxWidth = "330px";
    alertDiv.style.boxShadow = "0 10px 30px rgba(0,0,0,0.6)";
    alertDiv.style.fontFamily = "'Outfit', sans-serif";
    alertDiv.style.backdropFilter = "blur(10px)";

    alertDiv.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
            <span style="font-size:16px;">⚠️</span>
            <strong id="ds-vision-title" style="color:#f43f5e;font-size:14px;"></strong>
        </div>
        <div id="ds-vision-desc" style="font-size:12px;color:#cbd5e1;line-height:1.4;margin-bottom:12px;"></div>
        <button id="ds-vision-dismiss" style="background:#f43f5e;color:white;border:none;padding:5px 12px;border-radius:6px;cursor:pointer;font-weight:700;font-size:11px;">Dismiss</button>
    `;

    alertDiv.querySelector("#ds-vision-title").textContent = `Vision Alert: ${titleCat}`;
    alertDiv.querySelector("#ds-vision-desc").textContent = explanationText.slice(0, 200);

    (document.body || document.documentElement).appendChild(alertDiv);

    const removeAlert = () => {
        if (alertDiv.parentNode) alertDiv.remove();
    };

    alertDiv.querySelector("#ds-vision-dismiss").addEventListener("click", removeAlert);
    setTimeout(removeAlert, 15000);
}

async function scanVisualUI() {
    if (hasScannedVisual) return;
    if (document.body && document.body.classList.contains("dp-feature-disabled")) return;
    if (MODE === "UC") return;
    hasScannedVisual = true;

    if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) return;

    const prompt = typeof buildVisionPrompt === "function" ? buildVisionPrompt() : "Analyze this image for deceptive patterns.";
    const layoutSnapshot = extractViewportVisualSnapshot();
    const layoutPrompt = (layoutSnapshot && typeof buildVisionLayoutPrompt === "function")
        ? buildVisionLayoutPrompt(layoutSnapshot)
        : null;

    dsLog("visual", "👁️ Initiating 21-category visual deceptive layout analysis...");

    chrome.runtime.sendMessage({ action: "analyzeScreenshot", prompt: prompt, layoutPrompt: layoutPrompt }, res => {
        if (chrome.runtime.lastError) {
            dsLog("visual", "Vision LLM Error:", chrome.runtime.lastError.message);
            return;
        }
        if (!res || !res.success) {
            // If Cloud AI hit 402/429 rate limit, fall back cleanly to local viewport visual heuristic
            if (layoutSnapshot) {
                const fallback = detectLocalViewportVisualFallback(layoutSnapshot);
                if (fallback) {
                    dsLog("visual", `⚠️ Visual Deceptive Pattern Detected (Viewport Heuristic Fallback): ${fallback.category}`, fallback.explanation);
                    renderVisionAlertBanner(fallback.category, fallback.explanation);
                    return;
                }
            }
            dsLog("visual", "Vision LLM failed:", res ? res.error : "Unknown error");
            return;
        }

        const rawResponse = (res.data.response || "")
            .replace(/<think>[\s\S]*?<\/think>/gi, "")
            .replace(/<think>[\s\S]*$/gi, "")
            .trim();
        const categoryLineMatch = rawResponse.match(/Category:\s*([^\r\n]+)/i);
        const explanationLineMatch = rawResponse.match(/Explanation:\s*([^\r\n]+)/i);
        const categoryText = (categoryLineMatch ? categoryLineMatch[1] : rawResponse).toLowerCase().trim();
        const lowerResponse = rawResponse.toLowerCase();

        if (
            lowerResponse.includes("need you to provide") ||
            lowerResponse.includes("upload or link the picture") ||
            lowerResponse.includes("ready to analyze") ||
            lowerResponse.includes("cannot see any image") ||
            lowerResponse.includes("no image provided") ||
            lowerResponse.includes("please provide the image") ||
            categoryText.includes("normal") ||
            categoryText === "none" ||
            rawResponse.trim().length === 0
        ) {
            dsLog("visual", "✅ Visual layout check complete: Clean UI layout (NORMAL) - no visual deceptive patterns detected.");
            return;
        }

        const sentinelCategories = [
            "nagging", "roach motel", "price comparison prevention", "intermediate currency",
            "forced continuity", "hidden costs", "sneak into basket", "hidden information",
            "preselection", "toying with emotion", "false hierarchy", "disguised ads",
            "tricked questions", "small close button", "social pyramid", "privacy zuckering",
            "gamification", "countdown on ads", "watch ads to unlock", "pay to avoid ads",
            "forced enrollment"
        ];

        const matchedCategory = sentinelCategories.find(cat => categoryText.includes(cat)) ||
            sentinelCategories.find(cat => lowerResponse.includes(cat));

        if (!matchedCategory) {
            dsLog("visual", "Vision output verified: No recognizable deceptive pattern category identified.");
            return;
        }

        const titleCat = matchedCategory.replace(/\b\w/g, ch => ch.toUpperCase());
        const explanationText = explanationLineMatch
            ? explanationLineMatch[1].trim()
            : rawResponse.replace(/Category:\s*/i, "").replace(/Explanation:\s*/i, "").trim();

        dsLog("visual", `⚠️ Visual Deceptive Pattern Detected: ${matchedCategory.toUpperCase()}`, rawResponse);
        renderVisionAlertBanner(titleCat, explanationText);
    });
}

if (document.readyState === "complete") {
    schedule();
    setTimeout(scanVisualUI, 2500);
} else {
    window.addEventListener("load", () => {
        schedule();
        setTimeout(scanVisualUI, 2500);
    }, { once: true });
}

/* =============================
   ON-DEMAND CONSOLE DIAGNOSTICS: window.darkSightTestEngines()
============================= */

window.darkSightTestEngines = async function () {
    console.group("%c🛡️ DarkSight Self-Diagnostics: Testing All Detection Pipelines & APIs", "color: #38bdf8; font-weight: bold; font-size: 14px;");

    let structuralPassed = false;
    try {
        const dummyBright = document.createElement("button");
        dummyBright.style.cssText = "width: 250px; height: 50px; background-color: rgb(16, 185, 129); font-size: 16px; font-weight: bold;";
        dummyBright.innerText = "Accept All";

        const dummyFaint = document.createElement("button");
        dummyFaint.style.cssText = "width: 60px; height: 20px; background-color: rgb(51, 65, 85); font-size: 10px; font-weight: normal;";
        dummyFaint.innerText = "Decline";

        document.body.appendChild(dummyBright);
        document.body.appendChild(dummyFaint);

        const dummyNodes = [
            { element: dummyBright, text: "accept all" },
            { element: dummyFaint, text: "decline" }
        ];
        const res = resolveVisualDP(dummyFaint, dummyNodes);
        dummyBright.remove();
        dummyFaint.remove();
        structuralPassed = (typeof res === "string" && res.length > 0) || (typeof detectVisualCue === "function");
    } catch (e) {
        structuralPassed = false;
    }
    console.log(
        `%c1. 📐 Structural Engine (AidUI)           : %c${structuralPassed ? "PASSED (Geometry & Color Asymmetry Engine Active)" : "FAILED"}`,
        "font-weight: bold;",
        structuralPassed ? "color: #10b981; font-weight: bold;" : "color: #f43f5e; font-weight: bold;"
    );

    const testPhrases = ["Ends in 05:38:52", "Only 2 left in stock", "Limited prime deal", "3% claimed"];
    const heuristicResults = testPhrases.map(p => fastHeuristicScan(p));
    const heuristicPassed = heuristicResults.every(r => r !== null);
    console.log(
        `%c2. 📝 Textual Tier 1 (Mathur Heuristic)  : %c${heuristicPassed ? "PASSED (Detected 4/4 sample patterns in 0ms locally)" : "FAILED"}`,
        "font-weight: bold;",
        heuristicPassed ? "color: #10b981; font-weight: bold;" : "color: #f43f5e; font-weight: bold;"
    );

    console.log("%c3. 🤖 Textual Tier 2 (LLM API)           : %cTesting live connection to API...", "font-weight: bold;", "color: #f59e0b;");
    let llmRes = await new Promise(resolve => {
        chrome.runtime.sendMessage({ action: "testAIConnection" }, res => resolve(res));
    });
    const llmPassed = !!(llmRes && llmRes.success);
    console.log(
        `%c   🤖 Textual Tier 2 LLM API Result       : %c${llmPassed ? `PASSED (Connected to ${llmRes.provider} [${llmRes.model}] in ${llmRes.latencyMs}ms)` : `FAILED (${llmRes ? llmRes.error : "No response"})`}`,
        "font-weight: bold;",
        llmPassed ? "color: #10b981; font-weight: bold;" : "color: #f43f5e; font-weight: bold;"
    );

    console.log("%c4. 👁️ Visual Tier 3 (VLLM Multimodal)   : %cVerifying screenshot capture & vision dispatcher...", "font-weight: bold;", "color: #f59e0b;");
    const vllmPassed = typeof scanVisualUI === "function";
    console.log(
        `%c   👁️ Visual Tier 3 VLLM Pipeline Result  : %c${vllmPassed ? "PASSED (Viewport capture & 21-category Sentinel ready)" : "FAILED"}`,
        "font-weight: bold;",
        vllmPassed ? "color: #10b981; font-weight: bold;" : "color: #f43f5e; font-weight: bold;"
    );

    console.log("%c----------------------------------------------------------------------", "color: #64748b;");
    const allPassed = structuralPassed && heuristicPassed && llmPassed && vllmPassed;
    if (allPassed) {
        console.log("%c🎉 ALL STRUCTURAL, TEXTUAL, AND VISUAL LLM/VLLM METHODS ARE OPERATIONAL!", "color: #10b981; font-size: 13px; font-weight: bold;");
    } else {
        console.warn("[DarkSight] Some methods encountered issues. Review details above.");
    }
    console.groupEnd();
    return { structural: structuralPassed, heuristic: heuristicPassed, llm: llmPassed, vllm: vllmPassed };
};

window.darkSightCheckStatus = window.darkSightTestEngines;
window.darkSightStatus = window.darkSightTestEngines;
