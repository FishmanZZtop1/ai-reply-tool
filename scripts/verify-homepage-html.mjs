import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
    HOMEPAGE_H1, HOMEPAGE_TITLE, HOMEPAGE_DESCRIPTION, HOMEPAGE_OG_DESCRIPTION,
    HOMEPAGE_TWITTER_DESCRIPTION, HOW_TO, EXAMPLES, CUSTOMIZATION, BENEFITS,
    EXTENSION, FAQ, FINAL_CTA, USE_CASE_X_URL, chromeStoreUrl,
} from '../src/content/homepageCopy.js'
import {
    countBodyH1, countVisibleWords, decodeHtmlEntities, extractH1Texts,
    extractVisibleBodyText, phraseInFirstWords,
} from '../src/content/visibleText.js'

const html = readFileSync(resolve('dist/index.html'), 'utf8')
const visible = extractVisibleBodyText(html)
const wordCount = countVisibleWords(visible)
const h1Count = countBodyH1(html)
const failures = []
const home = 'https://aireplytool.com/'

function checkUnique(pattern, expected, label) {
    const values = Array.from(html.matchAll(pattern), match => decodeHtmlEntities(match[1]))
    if (values.length !== 1 || values[0] !== expected) {
        failures.push(`expected a single ${label} with value ${JSON.stringify(expected)}, found ${JSON.stringify(values)}`)
    }
}

checkUnique(/<title>(.*?)<\/title>/gi, HOMEPAGE_TITLE, 'title')
checkUnique(/<link rel="canonical" href="([^"]*)"/gi, home, 'canonical')
for (const [name, value] of Object.entries({
    description: HOMEPAGE_DESCRIPTION,
    'og:title': HOMEPAGE_TITLE,
    'twitter:title': HOMEPAGE_TITLE,
    'og:description': HOMEPAGE_OG_DESCRIPTION,
    'twitter:description': HOMEPAGE_TWITTER_DESCRIPTION,
    'og:url': home,
})) {
    checkUnique(new RegExp(`<meta (?:name|property)="${name}"\\s+content="([^"]*)"`, 'gi'), value, name)
}

if (h1Count !== 1 || extractH1Texts(html)[0] !== HOMEPAGE_H1) {
    failures.push(`expected one h1 reading "${HOMEPAGE_H1}"`)
}
if (wordCount < 800 || !phraseInFirstWords(visible, HOMEPAGE_H1, 100)) {
    failures.push('expected 800 visible body words and the primary phrase in the first 100 words')
}
if (/noindex|aggregateRating|ratingValue|ratingCount/i.test(html)) {
    failures.push('found an indexing block or unsupported rating')
}

const structured = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
if (structured.length !== 1) {
    failures.push('expected exactly one JSON-LD block')
} else {
    const data = JSON.parse(structured[0][1])
    if (data['@type'] !== 'WebApplication' || data.url !== home || data.alternateName !== HOMEPAGE_H1) {
        failures.push('web application schema is out of sync with the page')
    }
}

const article = html.match(/<article\b[^>]*id="prerendered-home"[^>]*>/i)
if (!article || /\shidden\b|display\s*:\s*none/i.test(article[0])) {
    failures.push('prerendered homepage article must be present and visible without JavaScript')
}
for (const section of [HOW_TO, EXAMPLES, CUSTOMIZATION, BENEFITS, EXTENSION, FAQ, FINAL_CTA]) {
    if (!html.includes(`<h2>${section.heading}</h2>`)) failures.push(`missing heading: ${section.heading}`)
    for (const item of section.items || []) {
        if (!html.includes(`<h3>${item.title}</h3>`) || !visible.includes(item.text || item.message)) {
            failures.push(`missing content: ${item.title}`)
        }
        for (const reply of item.replies || []) {
            if (!visible.includes(reply.text)) failures.push(`missing example: ${item.title} (${reply.tone})`)
        }
    }
}
for (const href of [USE_CASE_X_URL, '/privacy-policy.html', '/terms-of-service.html', '/cookie-policy.html']) {
    if (!html.includes(`href="${href}"`)) failures.push(`missing link: ${href}`)
}
const listing = html.match(/href="(https:\/\/chromewebstore\.google\.com\/[^"]*)"/)
if (listing ? !chromeStoreUrl(listing[1]) || visible.includes(EXTENSION.pending) : !visible.includes(EXTENSION.pending)) {
    failures.push('expected a valid Chrome Web Store listing or a pending notice')
}

process.stdout.write(`Homepage: ${wordCount} visible body words, ${h1Count} h1, ${EXAMPLES.items.length} scenarios, ${FAQ.items.length} questions.\n`)
if (failures.length > 0) {
    process.stderr.write(`${failures.join('\n')}\n`)
    process.exit(1)
}
