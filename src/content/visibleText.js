/**
 * Visible-word count for the built homepage.
 *
 * Method (also stated in the pull request):
 * 1. Take the HTML document after `vite build`.
 * 2. Keep only the <body> contents.
 * 3. Remove HTML comments, <script>, and <style>. Do not remove <noscript>
 *    (that text is visible when JavaScript is off). Do not read <title>,
 *    meta tags, or attribute text such as alt or aria-label.
 * 4. Strip the remaining tags and decode the named and numeric entities
 *    this homepage uses.
 * 5. Split the text on whitespace. A token counts as a word when it
 *    contains at least one letter or digit. Punctuation stays attached,
 *    so "send." is one word and "2.99" is one word.
 * 6. H1 count is the number of <h1> open tags left in the body after the
 *    same comment, script, and style removal.
 */

const NAMED_ENTITIES = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
}

export function decodeHtmlEntities(value) {
    return String(value)
        .replace(/&#(\d+);/g, (_, digits) => String.fromCodePoint(Number(digits)))
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&([a-z]+);/gi, (match, name) => {
            const replacement = NAMED_ENTITIES[name.toLowerCase()]
            return replacement === undefined ? match : replacement
        })
}

export function extractBodyInnerHtml(html) {
    const match = String(html).match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)
    if (!match) {
        throw new Error('HTML has no body element')
    }
    return match[1]
}

export function stripNonVisibleBodyMarkup(bodyInnerHtml) {
    return String(bodyInnerHtml)
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
}

export function extractVisibleBodyText(html) {
    const text = stripNonVisibleBodyMarkup(extractBodyInnerHtml(html))
        .replace(/<[^>]+>/g, ' ')
    return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim()
}

export function tokenizeVisibleWords(text) {
    return String(text)
        .split(/\s+/)
        .map((token) => token.trim())
        .filter((token) => /[A-Za-z0-9]/.test(token))
}

export function countVisibleWords(text) {
    return tokenizeVisibleWords(text).length
}

export function countBodyH1(html) {
    const stripped = stripNonVisibleBodyMarkup(extractBodyInnerHtml(html))
    const matches = stripped.match(/<h1\b[^>]*>/gi)
    return matches ? matches.length : 0
}

export function extractH1Texts(html) {
    const stripped = stripNonVisibleBodyMarkup(extractBodyInnerHtml(html))
    const matches = stripped.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)
    return Array.from(matches, (match) => (
        decodeHtmlEntities(match[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
    ))
}

function normalizeToken(token) {
    return token.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '')
}

export function phraseInFirstWords(text, phrase, wordLimit) {
    const tokens = tokenizeVisibleWords(text)
        .slice(0, wordLimit)
        .map(normalizeToken)
        .filter(Boolean)
    const parts = String(phrase).toLowerCase().split(/\s+/).filter(Boolean)

    for (let index = 0; index <= tokens.length - parts.length; index += 1) {
        const matched = parts.every((part, offset) => tokens[index + offset] === part)
        if (matched) {
            return true
        }
    }

    return false
}
