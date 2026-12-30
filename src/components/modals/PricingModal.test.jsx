import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { extractVisibleBodyText } from '../../content/visibleText'
import { ReplyTheme } from '../../ui/ReplyTheme'
import PricingModal from './PricingModal'

function renderPricing(props = {}) {
    return renderToStaticMarkup(<ReplyTheme><PricingModal isOpen {...props} /></ReplyTheme>)
}

describe('pricing dialog', () => {
    it('distinguishes the starter grant, permanent top-up and daily allowances', () => {
        const text = extractVisibleBodyText(`<body>${renderPricing()}</body>`)
        expect(text).toContain('500 free credits once')
        expect(text).toContain('100 credits for up to 5 drafts')
        expect(text).toMatch(/Welcome Pack.*\$9\.99.*2,000 permanent credits.*20 generations in total/)
        expect(text).toMatch(/Pro Membership.*\$29\.90.*Renews every month.*2,000 credits per day/)
        expect(text).toMatch(/Lifetime Pro.*\$188.*5,000 credits per day.*50 generations per day/)
        expect(text).toContain('midnight UTC')
        expect(text).not.toMatch(/flash sale|most popular|coupon|priority support|bonus/i)
    })

    it('labels a pending Chrome listing and shares the same account across plans', () => {
        vi.stubEnv('VITE_CHROME_WEB_STORE_URL', '')
        try {
            const html = renderPricing()
            expect(html).toContain('Chrome extension (coming soon)')
            expect(html).toContain('same account and credits')
            for (const site of ['Gmail', 'Outlook on the web', 'LinkedIn', 'WhatsApp Web', 'Slack']) {
                expect(html).toContain(site)
            }
        } finally {
            vi.unstubAllEnvs()
        }
    })

    it('restores non-renewing Pro without toggling it back to a subscription', () => {
        const html = renderPricing({ initialPlan: 'monthly_pro_once' })
        expect(html).toContain('Buy One Month')
        expect(html).toContain('$39.90')
        expect(html).not.toContain('Subscribe Now')
        expect(html).toContain('ring-[#ab0b76]')
    })

    it('locks billing choices and all purchases while one checkout is pending', () => {
        const html = renderPricing({ checkoutLoadingPlan: 'monthly_pro_auto' })
        expect(html.match(/<button[^>]* disabled=""/g)).toHaveLength(5)
        expect(html.match(/aria-busy="true"/g)).toHaveLength(1)
        expect(html).toContain('Redirecting...')
        expect(renderPricing({ checkoutError: 'Please retry.' })).toContain('role="alert"')
    })
})
