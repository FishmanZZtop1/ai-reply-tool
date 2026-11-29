import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
    HOMEPAGE_DESCRIPTION,
    HOMEPAGE_H1,
    HOMEPAGE_LEAD,
    HOMEPAGE_TITLE,
    prerenderedHomeWordCount,
    renderPrerenderedHomeHtml,
} from './homepageCopy'
import {
    countBodyH1,
    countVisibleWords,
    extractH1Texts,
    extractVisibleBodyText,
    phraseInFirstWords,
} from './visibleText'

const indexHtml = readFileSync(resolve('index.html'), 'utf8')

function documentFromArticle(articleHtml) {
    return `<!DOCTYPE html><html><head><title>${HOMEPAGE_TITLE}</title></head><body>${articleHtml}</body></html>`
}

describe('homepage prerender copy', () => {
    it('puts the phrase ai response in the title, the only h1, and the first 100 body words', () => {
        const html = documentFromArticle(renderPrerenderedHomeHtml())
        const visible = extractVisibleBodyText(html)
        const headings = extractH1Texts(html)

        expect(HOMEPAGE_TITLE).toContain('ai response')
        expect(HOMEPAGE_DESCRIPTION).toContain('ai response')
        expect(HOMEPAGE_H1).toContain('ai response')
        expect(HOMEPAGE_LEAD).toContain('ai response')
        expect(headings).toEqual([HOMEPAGE_H1])
        expect(countBodyH1(html)).toBe(1)
        expect(phraseInFirstWords(visible, 'ai response', 100)).toBe(true)
    })

    it('has at least 800 visible body words in the prerendered article', () => {
        expect(prerenderedHomeWordCount()).toBeGreaterThanOrEqual(800)
    })

    it('keeps the shell title and description aligned and drops the fake rating', () => {
        expect(indexHtml).toContain(`<title>${HOMEPAGE_TITLE}</title>`)
        expect(indexHtml).toContain(`content="${HOMEPAGE_DESCRIPTION}"`)
        expect(indexHtml).not.toContain('aggregateRating')
        expect(indexHtml).not.toContain('ratingValue')
        expect(indexHtml).not.toContain('ratingCount')

        const jsonLd = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
        expect(jsonLd).not.toBeNull()
        const structuredData = JSON.parse(jsonLd[1])
        expect(structuredData.aggregateRating).toBeUndefined()
        expect(structuredData['@type']).toBe('SoftwareApplication')
    })

    it('counts only visible body text, not the title or a script', () => {
        const html = [
            '<html><head><title>ai response in the title only</title></head><body>',
            '<h1>Hello</h1>',
            '<p>Visible copy.</p>',
            '<script>const hidden = "ai response should not count from script"</script>',
            '<style>.x::before { content: "style words"; }</style>',
            '</body></html>',
        ].join('')

        expect(countVisibleWords(extractVisibleBodyText(html))).toBe(3)
        expect(countBodyH1(html)).toBe(1)
    })
})
