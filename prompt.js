function buildPrompt(items){
const normalizedItems = items.map(item =>
    typeof item === "string" ? item : (item.promptText || item.text || "")
);

return `
Context:

Definition of Dark Patterns:
'Dark patterns' are user interface design techniques that use knowledge of human behavior to benefit the service provider by coercing, steering, tricking or deceiving users into making decisions that, if fully informed and capable of selecting alternatives, users might not make.

Classification of Dark Patterns:
You must classify each input UI text strictly into one of the 8 dark pattern categories below, or into 'Not Dark Pattern'.
Each dark pattern category definition below is constructed from its variants and paired with representative few-shot examples from benchmark data.

1. Misdirection:
Definition: 'Misdirection' includes 'attracting the user's attention to one thing in order to distract their attention from another' and 'use of visuals, confusing language, guilt, shame, or confirmshaming opt-out phrasing (steering users away from declining an offer) to intrigue or steer users to or away from particular choices'.
Examples:
- "No, I'll rather pay full price"
- "No thanks, I dont want a discount"

2. Urgency:
Definition: 'Urgency' means 'pressuring the user to accept deals or discounts with time limitations, count-down timers, or sale deadlines'.
Examples:
- "Items reserved for 15:00"
- "1 day 08:15:25"

3. Scarcity:
Definition: 'Scarcity' means 'pressuring the user to accept deals or discounts with indications of low stock, limited supply, high demand, or low availability'.
Examples:
- "1 LEFT"
- "87% offers claimed. Hurry up!"

4. Social Proof:
Definition: 'Social Proof' includes 'informing the user about the activity on the website (e.g., purchases, views, visits) to make the product more credible' and 'testimonials on a product page whose origin is unclear'.
Examples:
- "IN 43 PEOPLE'S SHOPPING BAG"
- "Armin Dinovic bought 10M Runescape 3 Gold Order total: 3,70€ About 10 seconds ago"

5. Obstruction:
Definition: 'Obstruction' includes 'making a process more difficult than it needs to be, with the intent of obstructing certain actions' and 'making it easy for the user to sign up or subscribe for a service but hard to cancel it'.
Examples:
- "You may change the items in your order, or cancel the Smartship at anytime, up until 3 days prior to the scheduled ship date of your Smartship by calling Customer Service at 1-800-518-0284"
- "We may also disclose your information to third parties who may contact you with details of other products and services which may be of interest. If you do not want your name and mailing details made available in this way please email opt-out@nextdirect.com"

6. Forced Action:
Definition: 'Forced Action' means 'requiring the user to perform an undesirable action (e.g., creating accounts or sharing information) to access certain functionality'.
Examples:
- "I would like to join Backstage Pass & agree to the Terms & Conditions & to receive emails & other promotional offers"
- "I agree to receive marketing emails from Natural Life and agree to our Privacy Policy and terms of use"

7. Sneaking:
Definition: 'Sneaking' includes 'hiding or delaying the relevant information from the user', 'adding additional products to shopping carts without their consent', 'revealing previously undisclosed charges to users right before the checkout' and 'enrolling users in a recurring subscription or payment plan without clear disclosure or their explicit consent'.
Examples:
- "Order Subtotal $19.99 Standard Delivery $12.99 Care & Handling $2.99 Tax $2.38 Total $38.35 Savings Today $10.00"
- "Purchase protection added"

8. Fake Discount:
Definition: 'Fake Discount' includes 'presenting an unrealistic or fabricated crossed-out reference price alongside an exaggerated discount claim to mislead users about savings' and 'advertising implausible countdown-paired discount percentages as a rare bargain'. Standard e-commerce prices, typical list prices, and store sale category filters are NOT Fake Discount.
Examples:
- "Original Price $1,199.00 - Yours for $19.99! (98% OFF) CLAIM NOW!"
- "Flat 90% off your 1st order! CLAIM NOW!"

9. Not Dark Pattern:
Definition: If a text does not clearly fall into the 8 dark pattern categories defined above, it is defined as 'Not Dark Pattern'. Factual webpage elements — including calendar or delivery dates (such as delivery date labels), navigation menus, sidebar filter options, brand names, product names or specifications, neutral buying links, review counts, shipping notices, plain prices, standard buttons, and incomplete text fragments — MUST always be classified as 'Not Dark Pattern'.

Input:
Evaluate each numbered UI item below completely independently by comparing it against the Context definitions and few-shot examples above. Note that some items may include a [Visual Context: ...] note describing asymmetric button styling or contrast.
Only classify an item as one of the 8 dark pattern categories if it clearly and unambiguously coerces, steers, tricks, or applies artificial pressure on the user. When neutral, factual, a navigation/filter label, a date, a brand, or uncertain, classify it as 'Not Dark Pattern'.

Texts to classify:
${normalizedItems.map((t, i) => `${i} | ${t}`).join("\n")}

Output:
Return EXACTLY one line per input ID in strictly one of these two formats (no extra text, markdown, or intro):
- If dark pattern: ID | <Category Name>: <Specific 1-sentence explanation tailored to THIS exact element (under 18 words)>
- If not dark pattern: ID | Not Dark Pattern

Example Output:
0 | Urgency: Displays the '1 day 08:15:25' deadline timer to rush the buyer into ordering immediately.
1 | Not Dark Pattern
2 | Scarcity: Warns 'Only 2 left' with 'order soon' to trigger fear of missing out.
3 | Misdirection: Uses confirmshaming wording ('rather pay full price') to discourage declining the offer.

CRITICAL OUTPUT RULES:
1. Return exactly one line for every input ID (0 through ${normalizedItems.length - 1}).
2. Allowed <Category Name> values are ONLY: Misdirection, Urgency, Scarcity, Social Proof, Obstruction, Forced Action, Sneaking, Fake Discount.
3. Explanations MUST specifically explain WHY the wording or styling of that exact element is manipulative (reference the element's specific claim, number, timer, or framing instead of giving a generic template). Keep it under 18 words.
4. For benign texts, output strictly "ID | Not Dark Pattern" with NO colon and NO explanation after it.
`;

}

function buildVisionPrompt() {
return `
Kindly conduct a comprehensive analysis of the given image to identify any deceptive patterns, employing the provided taxonomy. While examining the image, consider the following categories of deceptive patterns:
1. **Nagging**: Spot any repetitive and unexpected pop-up windows that disrupt user activities. 
2. **Roach Motel**: Identify scenarios where opting in is easy, but opting out is complicated or obscure. 
3. **Price Comparison Prevention**: Detect any elements that hinder direct comparisons of prices or plans. 
4. **Intermediate Currency**: Look for instances where virtual currencies are used to obscure real financial costs. 
5. **Forced Continuity**: Examine if users are charged after a trial period ends without clear advance notice. 
6. **Hidden Costs**: Check for the late disclosure of additional costs such as taxes, delivery, or service fees. 
7. **Sneak into Basket**: Identify if items not actively selected by users are automatically added to the shopping cart. 
8. **Hidden Information**: Ensure that essential options or actions are not concealed or difficult to find. 
9. **Preselection**: Look for cases where options are preselected by default, without explicit user consent. 
10. **Toying with Emotion**: Evaluate design elements such as language, colors, or styles that are intended to elicit emotional responses and pressure users into making decisions. 
11. **False Hierarchy**: Observe if any option is made to appear more significant than other equivalent choices. 
12. **Disguised Ads**: Detect if advertisements are designed to resemble normal content. 
13. **Tricked Questions**: Identify any confusing or misleadingly worded questions. 
14. **Small Close Button**: Check if close buttons are too small to be easily located or clicked.
15. **Social Pyramid**: Look for incentives encouraging users to share content with friends for rewards. 
16. **Privacy Zuckering**: Assess if default options necessitate sharing unnecessary personal information. 
17. **Gamification**: Note if users are required to repeatedly perform tasks to earn rewards. 
18. **Countdown on Ads**: Identify if timers restrict users from closing ads immediately. 
19. **Watch Ads to Unlock**: Check if users must watch advertisements to access particular features or rewards. 
20. **Pay to Avoid Ads**: Note if users are charged to remove adverts. 
21. **Forced Enrollment**: Determine if users must sign up or sign in before they can utilize the service.
Additional steps for a thorough review: - **UI Color and Text**: Assess the user interface design elements such as color schemes and text that might manipulate user decisions. Focus particularly on color contrasts and overall readability. - **Information Visibility**: Verify that critical information is easily accessible without reliance on hidden links or convoluted navigation paths. - **User Experience Flow**: Evaluate the user journey to ensure smooth navigation with minimal interruptions. - **Call-to-Action Design**: Examine the visibility and clarity of call-to-action buttons and links compared to dismissive or less prominent options. - **Consistency**: Ensure that design elements and user expectations remain consistent across different pages or sections.

Only report a category if the screenshot clearly demonstrates a deceptive design tactic from the 21 categories above. If the image shows a standard webpage, search results, filters, or normal e-commerce listing without manipulative UI tricks, return NORMAL.

Please return your findings in the following strict format (return ONLY the category name if found, or NORMAL if none found):
Category: [Insert Category Name or NORMAL]
Explanation: [A short 1-sentence explanation]
`;
}

function buildVisionLayoutPrompt(layoutSummary) {
return `
Analyze the following live webpage viewport layout summary using the 21 visual deceptive pattern categories below:
1. Nagging (intrusive popups interrupting user flow)
2. Roach Motel (easy sign-up, obscured opt-out/cancel)
3. Price Comparison Prevention (obscured price comparison)
4. Intermediate Currency (virtual tokens hiding cost)
5. Forced Continuity (hidden post-trial billing)
6. Hidden Costs (late fees/taxes added at checkout)
7. Sneak into Basket (unwanted add-ons in cart)
8. Hidden Information (vital terms/opt-outs visually concealed)
9. Preselection (pre-checked marketing/add-on options)
10. Toying with Emotion (manipulative guilt colors/wording)
11. False Hierarchy (oversized bright accept button vs tiny faint reject/decline)
12. Disguised Ads (ads styled as normal content)
13. Tricked Questions (confusing opt-in/opt-out phrasing)
14. Small Close Button (tiny hard-to-click modal close icon)
15. Social Pyramid (invite-friends reward pressure)
16. Privacy Zuckering (tricked oversharing defaults)
17. Gamification (repetitive reward tasks)
18. Countdown on Ads (timed unclosable overlays)
19. Watch Ads to Unlock (ad gates)
20. Pay to Avoid Ads (paid ad removal gates)
21. Forced Enrollment (blocking overlay forcing login/signup)

Viewport Layout Snapshot:
${layoutSummary}

Rules:
- Only flag a category if the layout snapshot clearly exhibits a manipulative visual pattern from the 21 categories above.
- Standard product listings, search bars, headers, and normal cookie disclosures without asymmetry or preselection MUST return Category: NORMAL.

Return strictly in this format:
Category: [Category Name or NORMAL]
Explanation: [Short 1-sentence explanation referencing this layout]
`;
}
