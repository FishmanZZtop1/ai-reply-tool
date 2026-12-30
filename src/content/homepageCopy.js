import { X_PATH, pages } from './replyPages.js'
import { countVisibleWords, extractVisibleBodyText } from './visibleText.js'

export const HOMEPAGE_TITLE = 'AI Response Generator for Emails & Texts | AI Reply Tool'
export const HOMEPAGE_DESCRIPTION = 'Paste a text or email into our AI response generator. Choose who sent it and the tone you want, then compare up to 5 drafts and copy the one you like.'
export const HOMEPAGE_OG_DESCRIPTION = 'Turn emails, texts, and conversations into personalized replies with AI. Choose your tone and compare up to 5 drafts.'
export const HOMEPAGE_TWITTER_DESCRIPTION = 'Generate personalized AI replies for emails, texts, and social media conversations.'
export const HOMEPAGE_H1 = 'AI Response Generator'
export const HOMEPAGE_LEAD = 'Paste a message like “Can we meet at 7 instead?” Choose a friendly tone and set Variations to 5 to compare five drafts.'
export const USE_CASE_X_URL = X_PATH

export const HOW_TO = {
    heading: 'How to Use Our AI Reply Generator',
    items: [
        {
            title: 'Paste Your Message',
            text: 'Paste the email, text, or conversation you want to answer. Include the earlier messages if they change what you need to say.',
        },
        {
            title: 'Customize Your Reply',
            text: 'Choose who sent the message, a reply style, and a length. Use Additional Notes for specifics, like a deadline you can meet.',
        },
        {
            title: 'Generate and Copy',
            text: 'Sign in to generate your drafts. Read through them, copy your favorite, and make any final edits in your email or chat app before you send it.',
        },
    ],
}

export const EXAMPLES = {
    heading: 'AI Response Examples for Different Situations',
    intro: 'These fictional messages and sample replies illustrate how changing the sender or tone can shape a draft. They were written for this guide.',
    items: [
        {
            title: 'Professional Email Replies',
            message: 'Can you send me the updated proposal by tomorrow morning?',
            replies: [
                { tone: 'Professional', sender: 'a client', text: 'Absolutely. I’ll finalize the proposal today and send it over by tomorrow morning.' },
                { tone: 'Friendly', sender: 'a colleague', text: 'Sure thing! I’ll get everything ready and send it your way tomorrow morning.' },
                { tone: 'Direct', sender: 'your manager', text: 'Yes, I’ll send it tomorrow morning.' },
            ],
        },
        {
            title: 'Customer Service Responses',
            message: 'My order hasn’t arrived yet, and it’s already three days late.',
            replies: [
                { tone: 'Professional', sender: 'a client', text: 'I’m sorry your order is late. Could you share your order number so I can look into the delay?' },
            ],
        },
        {
            title: 'Friendly Text Messages',
            message: 'Hey! Are you free this weekend? We should catch up.',
            replies: [
                { tone: 'Friendly', sender: 'a friend', text: 'Hey! I’d love to catch up 😊 How about grabbing coffee on Saturday afternoon?' },
            ],
        },
        {
            title: 'Dating App Replies',
            message: 'What’s your idea of a perfect first date?',
            replies: [
                { tone: 'Friendly', sender: 'a stranger', text: 'Good coffee, a long walk, and a conversation that makes us forget to check the time. What about you?' },
            ],
        },
        {
            title: 'Social Media Replies',
            message: 'This is really helpful! How did you get started?',
            replies: [
                { tone: 'Enthusiastic', sender: 'a stranger', text: 'Thanks! I started with a tiny weekend project and shared what I learned each week. Happy to point you to my first post!' },
            ],
            link: { href: USE_CASE_X_URL, label: 'X (Twitter) reply templates' },
        },
    ],
}

export const CUSTOMIZATION = {
    heading: 'Customize Your AI-Generated Replies',
    items: [
        { title: 'Choose Your Tone', text: 'Use Professional for a client update, Friendly for a catch-up, or Direct when a quick yes or no will do. You can also describe your own style.' },
        { title: 'Adjust Reply Length', text: 'Choose Shorter to confirm a time in one line. Try Longer when you need to explain a change of plans and suggest a new date.' },
        { title: 'Match the Relationship', text: 'Tell the generator who wrote to you. A request for more time might call for a clear deadline with your manager and a casual check-in with a friend.' },
        { title: 'Generate Multiple Replies', text: 'Set Variations to 1, 3, or 5. Compare different ways to say the same thing for the same 100 credits per generation.' },
    ],
}

export const BENEFITS = {
    heading: 'Why Choose AI Reply Tool?',
    items: [
        { title: 'Context-Aware Replies', text: 'Paste a whole exchange so your reply can address the question that started the thread as well as the latest message.' },
        { title: 'Flexible Writing Styles', text: 'Pick a scene like Work Email or Customer Service. Add a note such as “Apologize for the delay and offer a call on Friday.”' },
        { title: 'Multiple Drafts to Choose From', text: 'Use the arrows to move between drafts without losing the previous one. Open History in the generator to revisit an earlier reply on this device.' },
        { title: 'You’re Always in Control', text: 'Check names, dates, and promises before you paste the draft into your conversation. You decide what to send and when.' },
    ],
}

export const EXTENSION = {
    listing: 'https://chromewebstore.google.com/detail/ai-reply-tool/bejhfgaeajbmjigaiilmogmigfobbbjm',
    heading: 'Try the Chrome extension wherever you reply',
    text: 'Open AI Reply from an email or chat, or use the side panel. Choose your role, tone, length and thinking mode. Edit, rewrite, copy or insert a draft, then send it yourself. The extension keeps your last 20 replies on this device.',
    pending: 'Chrome Web Store listing coming soon',
    action: 'Install from Chrome Web Store',
}

export function chromeStoreUrl(value = EXTENSION.listing) {
    if (!value) return null
    try {
        const url = new URL(value)
        if (url.origin !== 'https://chromewebstore.google.com' || url.username || url.password) return null
        if (!/^\/detail\/(?:[^/]+\/)?[a-p]{32}\/?$/.test(url.pathname)) return null
        return url.origin + url.pathname
    } catch {
        return null
    }
}

export const CHECKOUT_TAX_NOTICE = 'Applicable taxes are added at checkout.'

export const FAQ = {
    heading: 'Frequently Asked Questions',
    items: [
        {
            title: 'What is an AI response generator?',
            text: 'An AI response generator helps you write an answer to a message you’ve received. AI Reply Tool gives you a draft you can review and copy into an email, text, or social media conversation.',
        },
        {
            title: 'How does the AI reply generator work?',
            text: 'It uses the message or notes you enter together with your settings. Paste up to 6,000 characters of conversation and add up to 1,200 characters of notes. Fill in at least one of those fields to generate a reply.',
        },
        {
            title: 'Is AI Reply Tool free to use?',
            text: 'New users get 500 free credits once. That covers 5 free generations at 100 credits each. Asking for five drafts in one generation still costs 100 credits. The starting credits don’t expire or renew each day.',
        },
        {
            title: 'What happens when I run out of credits?',
            text: `The Welcome Pack adds 2,000 permanent credits for $9.99. Pro includes 2,000 credits a day for $29.90 a month with automatic renewal or $39.90 for one month without renewal. Lifetime Pro costs $188 and includes 5,000 credits a day. Daily credits are used first and reset each day without rolling over. ${CHECKOUT_TAX_NOTICE}`,
            link: { href: '#extension-pricing', label: 'View plans and pricing' },
        },
        {
            title: 'Can AI help me write professional email replies?',
            text: 'Yes. Choose Work Email and the Professional style, then select a sender such as Client or Colleague. Add the details you need to confirm, such as a delivery date or a meeting time.',
        },
        {
            title: 'Can I use it to reply to text messages?',
            text: 'Yes. Try Social Chat for a quick message to a friend or Family for a family group chat. Turn off the emoji switch if you prefer plain text.',
        },
        {
            title: 'Can I customize the tone of my AI response?',
            text: 'Choose Professional, Friendly, Humorous, Direct, Subtle, or Enthusiastic under Reply Style. For a more specific tone, enter your own description, such as “warm but firm.”',
        },
        {
            title: 'Can I generate multiple replies at once?',
            text: 'Yes. Choose 1, 3, or 5 drafts under Variations. The tool shows one draft at a time. Move between them with the arrows, then copy the one you want to use.',
        },
        {
            title: 'Does AI Reply Tool automatically send messages?',
            text: 'No. The generator writes drafts. Copy the text into your email or chat, check it, and press send yourself.',
        },
        {
            title: 'Do I need an account to generate replies?',
            text: 'Yes. You can read the examples without an account. If you choose to generate while signed out, this browser can keep your input for up to an hour and generate automatically after sign-in if you have enough credits.',
        },
        {
            title: 'How is my conversation data handled?',
            text: 'Our AI provider processes the text you submit to generate replies. This browser can store up to 50 recent generations, including the original message and drafts. The server also keeps a copy of the generated drafts with the credit transaction. Remove sensitive details before you paste a conversation.',
            link: { href: '/privacy-policy.html', label: 'Privacy Policy' },
        },
    ],
}

export const FINAL_CTA = {
    heading: 'Ready to Write Your Next Reply?',
    text: 'Turn your next email, text, or conversation into a personalized response with AI.',
    action: 'Generate Your Reply',
}

export function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function renderLink(link) {
    return link ? ` <a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>` : ''
}

function renderItems(section) {
    return `<h2>${escapeHtml(section.heading)}</h2>` + section.items.map(({ title, text, link }) =>
        `<h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}${renderLink(link)}</p>`
    ).join('')
}

function renderExample({ title, message, replies, link }) {
    return [
        `<h3>${escapeHtml(title)}</h3>`,
        `<p><strong>Received message</strong> ${escapeHtml(message)}</p>`,
        ...replies.map(({ tone, sender, text }) =>
            `<p><strong>${escapeHtml(tone)} reply to ${escapeHtml(sender)}</strong> ${escapeHtml(text)}</p>`),
        renderLink(link),
    ].join('')
}

export function renderPrerenderedHomeHtml(storeUrl) {
    const listing = chromeStoreUrl(storeUrl)
    return [
        '<article id="prerendered-home">',
        '<p><a href="/">AI Reply Tool</a></p>',
        `<h1>${escapeHtml(HOMEPAGE_H1)}</h1>`,
        `<p>${escapeHtml(HOMEPAGE_LEAD)}</p>`,
        '<p id="generator">Enable JavaScript to generate a reply. You can read the examples and instructions below without it.</p>',
        renderItems(HOW_TO),
        `<h2>${escapeHtml(EXAMPLES.heading)}</h2><p>${escapeHtml(EXAMPLES.intro)}</p>`,
        ...EXAMPLES.items.map(renderExample),
        renderItems(CUSTOMIZATION),
        renderItems(BENEFITS),
        `<h2>${escapeHtml(EXTENSION.heading)}</h2><p>${escapeHtml(EXTENSION.text)}</p>`,
        listing
            ? `<a href="${escapeHtml(listing)}" target="_blank" rel="noopener noreferrer">${EXTENSION.action}</a>`
            : `<p>${EXTENSION.pending}</p>`,
        '<p>Gmail, Outlook, LinkedIn, WhatsApp Web and Slack share your website account and credits. Each generation or rewrite costs 100 credits.</p>',
        renderRelatedLinks(),
        renderItems(FAQ),
        '<p id="extension-pricing">Enable JavaScript to open the pricing options.</p>',
        `<h2>${escapeHtml(FINAL_CTA.heading)}</h2><p>${escapeHtml(FINAL_CTA.text)}</p>`,
        renderLink({ href: '#generator', label: FINAL_CTA.action }),
        '<footer><a href="/terms-of-service.html">Terms of Service</a> · <a href="/cookie-policy.html">Cookie Policy</a></footer>',
        '</article>',
    ].join('')
}

export function prerenderedHomeWordCount() {
    const html = `<!DOCTYPE html><html><body>${renderPrerenderedHomeHtml()}</body></html>`
    return countVisibleWords(extractVisibleBodyText(html))
}

export function renderRelatedLinks(current) {
    return '<nav><h2>Related tools, templates and guides</h2>' +
        (current ? '<a href="/">AI Response Generator</a> ' : '') +
        pages.filter(page => page !== current).map(page =>
            renderLink({ href: page.path, label: page.heading })).join('') + '</nav>'
}
