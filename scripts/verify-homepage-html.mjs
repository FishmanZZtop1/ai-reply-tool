import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { HOMEPAGE_H1, HOMEPAGE_TITLE } from '../src/content/homepageCopy.js'
import {
    countBodyH1,
    countVisibleWords,
    extractH1Texts,
    extractVisibleBodyText,
    phraseInFirstWords,
} from '../src/content/visibleText.js'

const distPath = resolve('dist/index.html')
const html = readFileSync(distPath, 'utf8')
const visible = extractVisibleBodyText(html)
const wordCount = countVisibleWords(visible)
const h1Count = countBodyH1(html)
const headings = extractH1Texts(html)
const failures = []

if (!html.includes('<title>') || html.split('<title>').length - 1 !== 1) {
    failures.push('expected exactly one title element')
}

if (!html.includes(HOMEPAGE_TITLE)) {
    failures.push('title is missing the phrase "ai response"')
}

if (h1Count !== 1) {
    failures.push(`expected exactly 1 h1, found ${h1Count}`)
}

if (headings[0] !== HOMEPAGE_H1) {
    failures.push(`h1 text was ${JSON.stringify(headings[0] || '')}`)
}

if (wordCount < 800) {
    failures.push(`expected at least 800 visible body words, found ${wordCount}`)
}

if (!phraseInFirstWords(visible, 'ai response', 100)) {
    failures.push('the phrase "ai response" is missing from the first 100 visible body words')
}

if (html.includes('aggregateRating') || html.includes('ratingValue') || html.includes('ratingCount')) {
    failures.push('structured data still includes an aggregate rating')
}

if (!html.includes('id="prerendered-home"')) {
    failures.push('prerendered homepage article is missing from dist/index.html')
}

const articleTag = html.match(/<article\b[^>]*id="prerendered-home"[^>]*>/i)
if (!articleTag) {
    failures.push('prerendered article tag is missing')
} else if (/\shidden\b/.test(articleTag[0]) || /display\s*:\s*none/i.test(articleTag[0])) {
    failures.push('prerendered article is hidden without JavaScript')
}

if (!/html\.js\s+#prerendered-home\s*\{[^}]*display\s*:\s*none/i.test(html)) {
    failures.push('missing the JavaScript-only hide rule for the static article')
}

const report = [
    `homepage visible body words: ${wordCount}`,
    `homepage h1 count: ${h1Count}`,
    'word count method: body text only, after removing comments, script, and style;',
    'tags stripped; entities decoded; whitespace-separated tokens that contain a letter or digit.',
    'title, meta, and attribute text are excluded. The static article is visible when the html.js class is absent.',
].join('\n')

process.stdout.write(`${report}\n`)

if (failures.length > 0) {
    process.stderr.write(`${failures.join('\n')}\n`)
    process.exit(1)
}
