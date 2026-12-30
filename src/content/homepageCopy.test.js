import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReplyTheme } from '../ui/ReplyTheme.jsx'
import { pages, pageForPath } from './replyPages.js'
import { renderPageHtml } from '../../scripts/render-reply-page.js'
import ProductSections from '../components/ProductSections.jsx'
import FAQSection from '../components/FAQSection.jsx'
import PricingModal from '../components/modals/PricingModal.jsx'
import ProfileEditModal from '../components/modals/ProfileEditModal.jsx'
import DeleteAccountModal from '../components/modals/DeleteAccountModal.jsx'
import {
    HOMEPAGE_DESCRIPTION, HOMEPAGE_H1, HOMEPAGE_LEAD, HOMEPAGE_TITLE,
    HOMEPAGE_OG_DESCRIPTION, HOMEPAGE_TWITTER_DESCRIPTION, USE_CASE_X_URL,
    HOW_TO, EXAMPLES, CUSTOMIZATION, BENEFITS, FAQ, FINAL_CTA, EXTENSION,
    prerenderedHomeWordCount, renderPrerenderedHomeHtml, chromeStoreUrl,
} from './homepageCopy'
import {
    countBodyH1, countVisibleWords, decodeHtmlEntities, extractH1Texts,
    extractVisibleBodyText, phraseInFirstWords,
} from './visibleText'

const indexHtml = readFileSync(resolve('index.html'), 'utf8')
const article = renderPrerenderedHomeHtml()
const html = `<html><body>${article}</body></html>`
const visible = extractVisibleBodyText(html)

describe('homepage prerender copy', () => {
    it('keeps the agreed title, single h1, lead and description in the initial document', () => {
        expect(HOMEPAGE_TITLE).toBe('AI Response Generator for Emails & Texts | AI Reply Tool')
        expect(HOMEPAGE_DESCRIPTION).toBe('Paste a text or email into our AI response generator. Choose who sent it and the tone you want, then compare up to 5 drafts and copy the one you like.')
        expect(HOMEPAGE_H1).toBe('AI Response Generator')
        expect(extractH1Texts(html)).toEqual([HOMEPAGE_H1])
        expect(visible).toContain(HOMEPAGE_LEAD)
        expect(phraseInFirstWords(visible, HOMEPAGE_H1, 100)).toBe(true)
        expect(prerenderedHomeWordCount()).toBeGreaterThanOrEqual(800)
    })

    it('keeps the shell and share metadata aligned without fabricated ratings', () => {
        const shell = decodeHtmlEntities(indexHtml)
        expect(shell).toContain(`<title>${HOMEPAGE_TITLE}</title>`)
        expect(shell).toContain(`content="${HOMEPAGE_DESCRIPTION}"`)
        expect(shell).toContain(`content="${HOMEPAGE_OG_DESCRIPTION}"`)
        expect(shell).toContain(`content="${HOMEPAGE_TWITTER_DESCRIPTION}"`)
        expect(shell).not.toMatch(/aggregateRating|ratingValue|ratingCount/)
        const data = JSON.parse(indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
        expect(data).toMatchObject({
            '@type': 'WebApplication',
            alternateName: HOMEPAGE_H1,
            url: 'https://aireplytool.com/',
            offers: { price: 0, name: '5 free generations for new users' },
        })
    })

    it('includes examples, options, billing and privacy facts in both React and static copy', () => {
        const react = renderToStaticMarkup(createElement(ReplyTheme, null,
            createElement(ProductSections), createElement(FAQSection)))
        const live = extractVisibleBodyText(`<body>${react}</body>`)
        expect(HOW_TO.items).toHaveLength(3)
        expect(EXAMPLES.items).toHaveLength(5)
        expect(EXAMPLES.items[0].replies.map(r => r.tone)).toEqual(['Professional', 'Friendly', 'Direct'])
        expect(CUSTOMIZATION.items).toHaveLength(4)
        expect(BENEFITS.items).toHaveLength(4)
        expect(FAQ.items.length).toBeGreaterThanOrEqual(10)
        for (const content of [visible, live]) {
            for (const section of [HOW_TO, EXAMPLES, CUSTOMIZATION, BENEFITS, EXTENSION, FAQ, FINAL_CTA]) {
                expect(content).toContain(section.heading)
                for (const item of section.items || []) {
                    expect(content).toContain(item.title)
                    expect(content).toContain(item.text || item.message)
                    for (const reply of item.replies || []) expect(content).toContain(reply.text)
                }
            }
            for (const fact of ['fictional messages', '500 free credits once', '100 credits each', '6,000 characters',
                '1,200 characters', '$9.99', '$29.90', '$39.90', '$188', 'Applicable taxes are added at checkout.',
                '50 recent generations', 'credit transaction']) {
                expect(content).toContain(fact)
            }
            expect(content).not.toMatch(/\p{Script=Han}|\b100%|milliseconds|unlimited free|This explanation does not/iu)
        }
        for (const markup of [article, react]) {
            for (const url of [USE_CASE_X_URL, '/privacy-policy.html', '#generator', '#extension-pricing']) {
                expect(markup).toContain(`href="${url}"`)
            }
        }
        expect(live).not.toContain('Enable JavaScript')
        expect(react.match(/data-accordion-control/g)).toHaveLength(FAQ.items.length)
    })

    it('shows tax next to each checkout action and keeps account dialogs in English', () => {
        const renderDialog = component => extractVisibleBodyText('<body>' + renderToStaticMarkup(
            createElement(ReplyTheme, null, createElement(component, { isOpen: true })),
        ) + '</body>')
        const prices = renderDialog(PricingModal)
        expect(prices.match(/Applicable taxes are added at checkout\./g)).toHaveLength(3)
        for (const action of ['Buy Now', 'Subscribe Now', 'Get Lifetime Access']) {
            expect(prices).toContain(action + ' Applicable taxes are added at checkout.')
        }
        const profile = renderDialog(ProfileEditModal)
        const remove = renderDialog(DeleteAccountModal)
        expect(profile).toContain('Upload image')
        expect(remove).toContain('Permanently Delete Account')
        expect(prices + profile + remove).not.toMatch(/\p{Script=Han}/u)
    })

    it('uses the same directory URL for the X guide, sitemap and canonical', () => {
        const url = `https://aireplytool.com${USE_CASE_X_URL}`
        expect(USE_CASE_X_URL).toBe('/use-cases/how-to-manage-x-replies-with-ai/')
        expect(readFileSync('public/sitemap.xml', 'utf8')).toContain(`<loc>${url}</loc>`)
        expect(renderPageHtml(indexHtml, pageForPath(USE_CASE_X_URL))).toContain(`rel="canonical" href="${url}"`)
    })

    it.each(pages)('prerenders $heading including all example drafts and FAQs', page => {
        const output = renderPageHtml(indexHtml, page)
        expect(extractH1Texts(output)).toEqual([page.heading])
        expect(pageForPath(page.path + 'index.html')).toBe(page)
        expect(pageForPath(page.path.slice(0, -1))).toBe(page)
        for (const pair of [...page.faq, ...page.replies]) {
            for (const text of pair) expect(extractVisibleBodyText(output)).toContain(text)
        }
    })

    it('counts only visible body text, not the title or a script', () => {
        const document = [
            '<html><head><title>ai response in the title only</title></head><body>',
            '<h1>Hello</h1>',
            '<p>Visible copy.</p>',
            '<script>const hidden = "ai response should not count from script"</script>',
            '<style>.x::before { content: "style words"; }</style>',
            '</body></html>',
        ].join('')
        expect(countVisibleWords(extractVisibleBodyText(document))).toBe(3)
        expect(countBodyH1(document)).toBe(1)
    })
})

describe('Chrome Web Store listing', () => {
    afterEach(() => vi.unstubAllEnvs())
    const id = 'abcdefghijklmnopabcdefghijklmnop'
    const listing = `https://chromewebstore.google.com/detail/ai-reply-tool/${id}`
    it.each([
        null, '', 'not a url', 'javascript:alert(1)', 'https://chromewebstore.google.com/',
        listing.replace('https:', 'http:'), listing.replace('.com/', '.com.invalid/'),
        listing.replace('//', '//user@'), listing.replace('/detail/', '/search/'),
        listing.replace(id, 'placeholder'), listing.replace(id, 'z'.repeat(32)),
    ])('leaves no link for missing or invalid configuration %s', (value) => {
        expect(chromeStoreUrl(value)).toBeNull()
        const output = renderPrerenderedHomeHtml(value)
        expect(output).toContain(EXTENSION.pending)
        expect(output).not.toContain('chromewebstore.google.com')
    })

    it('defaults both static and React views to the approved public listing', () => {
        vi.stubEnv('VITE_CHROME_WEB_STORE_URL', undefined)
        const url = 'https://chromewebstore.google.com/detail/ai-reply-tool/bejhfgaeajbmjigaiilmogmigfobbbjm'
        expect(chromeStoreUrl()).toBe(url)
        expect(renderPrerenderedHomeHtml()).toContain(`href="${url}"`)
        const react = renderToStaticMarkup(createElement(ReplyTheme, null, createElement(ProductSections)))
        expect(react).toContain(`href="${url}"`)
        expect(react).not.toContain(EXTENSION.pending)
    })

    it('renders a disabled button until a listing is configured, then a secure external link', () => {
        vi.stubEnv('VITE_CHROME_WEB_STORE_URL', '')
        const render = () => renderToStaticMarkup(createElement(ReplyTheme, null, createElement(ProductSections)))
        const pending = render()
        expect(pending).toContain(EXTENSION.pending)
        expect(pending).toMatch(/<button[^>]* disabled=""/)
        expect(pending).not.toContain('chromewebstore.google.com')
        vi.stubEnv('VITE_CHROME_WEB_STORE_URL', listing)
        const linked = render()
        expect(linked).toContain(`href="${listing}" target="_blank" rel="noopener noreferrer"`)
        expect(linked).not.toContain(EXTENSION.pending)
    })

    it('links directly to a configured listing and drops tracking parameters', () => {
        expect(chromeStoreUrl(listing.replace('ai-reply-tool/', ''))).toBe(listing.replace('ai-reply-tool/', ''))
        const output = renderPrerenderedHomeHtml(`${listing}?utm_source=example`)
        expect(output).toContain(`href="${listing}" target="_blank" rel="noopener noreferrer"`)
        expect(output).not.toContain(EXTENSION.pending)
    })
})
