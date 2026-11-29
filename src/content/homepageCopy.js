import { countVisibleWords, extractVisibleBodyText } from './visibleText.js'

export const HOMEPAGE_TITLE = 'AI Reply Tool | Paste a conversation, get an ai response you can send'

export const HOMEPAGE_DESCRIPTION = 'Paste a conversation and get an ai response you can copy and send. AI Reply Tool drafts the reply from your message, notes, and tone choices.'

export const HOMEPAGE_H1 = 'Paste a conversation, get an ai response you can send'

export const HOMEPAGE_LEAD = 'AI Reply Tool writes an ai response from a conversation you paste. You copy that draft and send it yourself in email, a chat, or a social app. The tool does not sign in to those accounts, and it does not send the message for you.'

export const HOMEPAGE_SECTIONS = [
    {
        kind: 'p',
        text: 'The generator form on this homepage needs JavaScript. This explanation does not. When the form is available, you paste the conversation, choose how the reply should sound, and generate. When the form is not available, the inputs and outputs below are the same product, described in the page itself.',
    },
    {
        kind: 'h2',
        text: 'What you provide',
    },
    {
        kind: 'p',
        text: 'The field labeled Message You\'re Replying To is the conversation you want to answer. Paste or type the email, direct message, public reply, support note, or other text you received. The field accepts up to 6000 characters. Additional Notes is optional and accepts up to 1200 characters. Notes carry your intent, such as a polite decline, a thank-you, or an apology. They guide the draft. They are not a second message for the tool to answer. You must put text in the message, the notes, or both. If both are empty, generation does not run.',
    },
    {
        kind: 'h2',
        text: 'Choices that change the draft',
    },
    {
        kind: 'p',
        text: 'Reply Scene is a set of choices: Opening Line, Work Email, Social Chat, Family, Customer Service, Dating, and Job Interview. You can clear a selected choice, or type a custom scene when none of those fit. Who Sent This is the role of the person who wrote the pasted message: Boss or Manager, Colleague, Friend, Family, Partner, Client, or Stranger, or a custom role. Reply Style is Professional, Friendly, Humorous, Direct, Subtle, or Enthusiastic, or a custom style. Length is Shorter or Longer. The form starts on Shorter. Variations is 1, 3, or 5. The form starts on 3. Use Emoji is a switch, and it starts on. These choices travel with the text you pasted. They stay on this one form. They do not open a different product for each situation.',
    },
    {
        kind: 'h2',
        text: 'What you get back',
    },
    {
        kind: 'p',
        text: 'One request returns the number of drafts you selected. Each draft is written as a message from you to the person who sent the original text. The generator is instructed to write that sendable message, not advice about what you might say, and not a note from an assistant to you. On the page, one draft is shown at a time. A copy control puts that draft on your clipboard. When you asked for more than one draft, previous and next controls move between them, and a counter shows which draft you are reading, such as 1 / 3. You then paste the draft into the app where the conversation actually lives and send it yourself.',
    },
    {
        kind: 'p',
        text: 'This browser keeps a local history of up to 50 recent generations. Each entry stores the drafts and a title taken from the message you pasted. That history stays on the device. It is not a public review, and this page does not turn it into a rating or a testimonial.',
    },
    {
        kind: 'p',
        text: 'The language of the draft follows the message you pasted. If the message is empty, it follows the notes. The server looks at the characters and can treat the text as Japanese, Korean, Chinese, Russian, Arabic, Hindi, or English. The model is told to write in that language and not to mix languages unless the text you pasted already mixes them. Blank text is treated as English. The homepage sends language as automatic. You do not pick a language from a separate menu.',
    },
    {
        kind: 'h2',
        text: 'Sign-in and credits',
    },
    {
        kind: 'p',
        text: 'Generation requires a signed-in account. If you are signed out, the login window opens. The form can keep the current draft in this browser for one hour and generate it after you sign in, when the account has enough credits. Sign-in is an email code, or Google, GitHub, or X when that button is enabled. A new account receives 500 permanent credits one time. An account that already received that bonus does not receive it again. Each generation costs 100 credits. If the balance is below 100, the pricing window opens instead of generating.',
    },
    {
        kind: 'p',
        text: 'Timed credits, when a plan includes them, are spent before permanent credits. Timed credits reset each day and do not roll over. An invite code adds 200 permanent credits to the person who shared the code. You cannot redeem your own code, and an account can redeem one invite code.',
    },
    {
        kind: 'h2',
        text: 'Plans shown in the product',
    },
    {
        kind: 'p',
        text: 'The pricing window lists three paid options next to the free starting balance. The 2000 Credits Welcome Pack is a one-time purchase at $2.99. That screen describes the pack as 1500 credits plus a 500 credit bonus, permanent credits that do not expire, purchases you can stack, and a 10 percent coupon after use. Pro Membership is $29.90 when it renews automatically, and the screen says that renewal can be canceled. A one-month Pro pass with no renewal is $39.90. Both Pro options are described as 2000 timed credits per day that reset daily. Lifetime Pro is $188 and is described as 5000 timed credits per day on the same daily reset, plus priority support and access to new features. A free account does not receive a daily timed allowance. Its starting balance is the one-time 500 permanent credits. Checkout leaves this site for the payment page and returns through the existing payment flow.',
    },
    {
        kind: 'h2',
        text: 'What the service keeps',
    },
    {
        kind: 'p',
        text: 'The pasted message is not saved as the original text in the generation record. That record stores a hash of the message, the character count, the number of variations, the detected language, the model name, and the status. The drafts come back to the browser so you can read and copy them. A copy of those drafts is also stored with the credit charge, so a finished request can be returned again if the same request is repeated. Separately, this browser keeps the local history described above. Read a draft before you send it. The draft is only as specific as the conversation and the notes you provided.',
    },
    {
        kind: 'h2',
        text: 'One pass through the form',
    },
    {
        kind: 'p',
        text: 'Copy the conversation you need to answer. Paste it into Message You\'re Replying To. Add notes when the draft needs a specific intent, such as declining, thanking someone, or apologizing. Choose the scene, who sent the message, and the style. Choose shorter or longer, choose 1, 3, or 5 drafts, and decide whether emoji belongs in the reply. Sign in if you need to. Generate. Read the drafts. Copy the one you will send. The ai response is that draft. Sending it is still your action, in your own mail, chat, or social app.',
    },
    {
        kind: 'p',
        text: 'Work email, customer support, and social replies are choices on this same form. The homepage also names other situations the form is aimed at, including family messages, dating, job applications, academic writing, and business proposals. Those labels change the instructions for the draft. They are not separate tools, and this page does not split them into their own sections. A separate article already on the site describes using the tool for replies on X.',
    },
    {
        kind: 'h2',
        text: 'Limits that are built in',
    },
    {
        kind: 'p',
        text: 'The message stops at 6000 characters and the notes stop at 1200. At least one of those fields has to contain text. A request costs 100 credits. The Generate control stays off while a request is already running, and it stays off when both text fields are empty. There is no separate mobile app, browser extension, or inbox plugin in this product. You use the website. Questions can go to hello@aireplytool.com.',
    },
    {
        kind: 'links',
        items: [
            { href: '/use-cases/how-to-manage-x-replies-with-ai', label: 'How to manage X replies with AI' },
            { href: '/privacy-policy.html', label: 'Privacy Policy' },
            { href: '/terms-of-service.html', label: 'Terms of Service' },
            { href: '/cookie-policy.html', label: 'Cookie Policy' },
        ],
    },
]

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function renderSectionHtml(section) {
    switch (section.kind) {
        case 'h2':
            return `<h2>${escapeHtml(section.text)}</h2>`
        case 'p':
            return `<p>${escapeHtml(section.text)}</p>`
        case 'ul':
            return `<ul>${section.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
        case 'links':
            return `<ul>${section.items.map((item) => (
                `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`
            )).join('')}</ul>`
        default: {
            const unknownKind = section.kind
            throw new Error(`Unknown homepage section: ${unknownKind}`)
        }
    }
}

export function renderPrerenderedHomeHtml() {
    const sections = HOMEPAGE_SECTIONS.map((section) => renderSectionHtml(section)).join('')
    return [
        '<article id="prerendered-home">',
        '<p><a href="/">AI Reply Tool</a></p>',
        `<h1>${escapeHtml(HOMEPAGE_H1)}</h1>`,
        `<p>${escapeHtml(HOMEPAGE_LEAD)}</p>`,
        sections,
        '</article>',
    ].join('')
}

export function prerenderedHomeWordCount() {
    const html = `<!DOCTYPE html><html><body>${renderPrerenderedHomeHtml()}</body></html>`
    return countVisibleWords(extractVisibleBodyText(html))
}
