import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'
import { UnstyledButton } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { Check, Puzzle, X } from 'lucide-react'
import { modalContent } from '../../motion/config'
import { CHECKOUT_TAX_NOTICE, chromeStoreUrl } from '../../content/homepageCopy'
import { useDialogFocus } from './useDialogFocus'

const control = 'min-h-11 text-center font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#980969] disabled:opacity-60 disabled:cursor-not-allowed motion-safe:transition-transform motion-safe:duration-100 ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:enabled:active:not-focus-visible:scale-[0.98] motion-safe:enabled:active:duration-150'
const berry = 'bg-gradient-to-r from-[#ab0b76] to-[#c1286a] text-white'
const fade = { duration: 0.2, ease: [0.23, 1, 0.32, 1] }

function PricingCard({ title, icon, terms, price, billing, features, className, actionClass,
    plan, action, onCheckout, checkoutLoadingPlan, initialPlan, targetRef, lifetime = false }) {
    const tilt = useMediaQuery('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    const rotateX = useMotionValue(0)
    const rotateY = useMotionValue(0)
    const springRotateX = useSpring(rotateX, { stiffness: 300, damping: 30 })
    const springRotateY = useSpring(rotateY, { stiffness: 300, damping: 30 })

    function handleMouseMove(event) {
        const rect = event.currentTarget.getBoundingClientRect()
        rotateY.set(((event.clientX - rect.left) / rect.width - 0.5) * 8)
        rotateX.set((0.5 - (event.clientY - rect.top) / rect.height) * 8)
    }

    const targeted = plan === initialPlan
    return (
        <motion.div
            ref={targeted ? targetRef : undefined}
            role="group" aria-label={title} tabIndex={targeted ? -1 : undefined}
            className={`flex min-w-0 flex-col rounded-2xl border p-4 sm:p-5 ${className} ${targeted ? 'scroll-mt-3 ring-2 ring-[#ab0b76] outline-none' : ''}`}
            onMouseMove={tilt ? handleMouseMove : undefined}
            onMouseLeave={() => { rotateX.set(0); rotateY.set(0) }}
            style={tilt ? { rotateX: springRotateX, rotateY: springRotateY, transformPerspective: 1000 } : undefined}
        >
            <div className="text-center">
                <div className="text-4xl mb-2" aria-hidden="true">{icon}</div>
                <h3 className="text-xl font-bold text-gray-900">{title}</h3>
                <div className="flex min-h-13 items-center justify-center my-2 text-sm text-gray-700">{terms}</div>
                <div aria-live="polite" aria-atomic="true">
                    <div className={`text-4xl font-bold tabular-nums ${lifetime ? 'text-amber-800' : 'text-[#ab0b76]'}`}>{price}</div>
                    <p className="text-sm text-gray-600 mt-1">{billing}</p>
                </div>
            </div>
            <ul className="space-y-2 my-5 text-sm text-gray-700">
                {features.map(feature => (
                    <li key={feature} className="flex items-start gap-2">
                        <Check aria-hidden="true" size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                        {feature}
                    </li>
                ))}
            </ul>
            <UnstyledButton
                onClick={() => onCheckout?.(plan)}
                disabled={Boolean(checkoutLoadingPlan)}
                aria-busy={checkoutLoadingPlan === plan}
                aria-describedby={`${plan}-tax`}
                className={`${control} mt-auto w-full py-2.5 rounded-xl text-sm ${actionClass}`}
            >
                {checkoutLoadingPlan === plan ? 'Redirecting...' : action}
            </UnstyledButton>
            <p id={`${plan}-tax`} className="mt-3 text-center text-xs text-gray-600">{CHECKOUT_TAX_NOTICE}</p>
        </motion.div>
    )
}

const PricingModal = memo(function PricingModal({ isOpen, onClose, onCheckout, checkoutLoadingPlan, checkoutError = '', initialPlan = '' }) {
    const dialog = useDialogFocus(isOpen, onClose)
    const [autoRenew, setAutoRenew] = useState(initialPlan !== 'monthly_pro_once')
    const targetRef = useRef(null)
    const [keyboardOpen] = useState(() => typeof document !== 'undefined' && document.activeElement?.matches(':focus-visible'))
    const reduced = useMediaQuery('(prefers-reduced-motion: reduce)', false, { getInitialValueInEffect: false })
    const error = useRef(null)
    const close = useRef(null)

    // Mantine defers initial focus. Capture a fast Escape as soon as the dialog mounts.
    useLayoutEffect(() => {
        if (!isOpen) return
        const target = targetRef.current
        // Start Tab navigation on the chosen plan. Keep the heading when all cards fit.
        const focus = target ?? close.current
        focus?.focus({ preventScroll: true })
        if (target) {
            const stacked = target.offsetTop > target.parentElement.firstElementChild.offsetTop
            target.scrollIntoView({ block: stacked ? 'start' : 'nearest' })
        }
    }, [isOpen, initialPlan])

    useEffect(() => {
        if (checkoutLoadingPlan) close.current?.focus({ preventScroll: true })
        if (checkoutError) {
            error.current?.focus({ preventScroll: true })
            error.current?.scrollIntoView({ block: 'nearest' })
        }
    }, [checkoutLoadingPlan, checkoutError])

    if (!isOpen) return null

    const checkout = { onCheckout, checkoutLoadingPlan, initialPlan, targetRef }
    const listing = chromeStoreUrl(import.meta.env.VITE_CHROME_WEB_STORE_URL)
    return (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-3 sm:p-4">
            <motion.div
                className="absolute inset-0 bg-black/30 backdrop-blur-[8px] [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none"
                initial={keyboardOpen ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={fade}
                onClick={onClose}
            />
            <motion.div
                {...dialog}
                aria-labelledby="pricing-dialog-title"
                className="relative w-full max-w-lg min-[860px]:max-w-[60rem] max-h-[94dvh] overflow-y-auto overscroll-contain scroll-pt-14 rounded-3xl border border-white/60 bg-white/95 p-4 sm:p-7 shadow-[0_25px_80px_rgba(0,0,0,0.15)]"
                initial={keyboardOpen ? false : { opacity: 0, transform: reduced ? 'none' : 'translateY(40px) scale(0.95)' }}
                animate={{ opacity: 1, transform: reduced ? 'none' : 'translateY(0px) scale(1)' }}
                transition={reduced ? fade : modalContent.visible.transition}
            >
                <div className="sticky z-10 -top-4 -mx-4 -mt-4 sm:-top-7 sm:-mx-7 sm:-mt-7 h-14 flex items-center justify-center bg-white">
                    <span className="text-xs font-bold uppercase tracking-widest text-[#ab0b76]">Pricing</span>
                    <UnstyledButton
                        ref={close}
                        onClick={onClose}
                        aria-label="Close pricing modal"
                        className={`${control} absolute right-2 sm:right-4 w-11 flex items-center justify-center rounded-xl text-gray-600 hover:bg-gray-100`}
                    >
                        <X size={20} aria-hidden="true" />
                    </UnstyledButton>
                </div>
                <div className="text-center mb-5">
                    <h2 id="pricing-dialog-title" className="text-2xl sm:text-3xl font-bold text-gray-900">Choose Your Plan</h2>
                    <p className="mt-2 text-sm text-gray-600">
                        New users get 500 free credits once. Each generation or rewrite costs 100 credits for up to 5 drafts.
                    </p>
                </div>
                {checkoutError && (
                    <div ref={error} tabIndex={-1} role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 wrap-anywhere">
                        {checkoutError}
                    </div>
                )}
                <div className="grid min-[860px]:grid-cols-3 gap-5">
                    <PricingCard
                        {...checkout}
                        className="bg-white/80 border-gray-200 shadow-[0_4px_20px_rgba(0,0,0,0.04)]"
                        icon="💎" title="Welcome Pack"
                        terms="For occasional replies"
                        price="$9.99" billing="One-time purchase"
                        features={['2,000 permanent credits', '20 generations in total', 'Unused credits never expire']}
                        plan="credit_pack_starter" action="Buy Now"
                        actionClass="border border-gray-300 text-gray-700 hover:border-[#ab0b76]"
                    />
                    <PricingCard
                        {...checkout}
                        className="bg-gradient-to-br from-pink-50/80 to-pink-100/80 border-pink-200 shadow-[0_8px_30px_rgba(228,19,162,0.15)]"
                        icon="👑" title="Pro Membership"
                        terms={
                            <div role="group" aria-label="Pro billing" className="inline-flex p-1 bg-white/90 rounded-full shadow-sm">
                                {[true, false].map(recurring => (
                                    <UnstyledButton
                                        key={String(recurring)}
                                        disabled={Boolean(checkoutLoadingPlan)}
                                        aria-pressed={autoRenew === recurring}
                                        onClick={() => setAutoRenew(recurring)}
                                        className={`${control} px-2.5 py-2 rounded-full text-xs ${autoRenew === recurring ? berry : 'text-gray-600 hover:bg-pink-50'}`}
                                    >
                                        {recurring ? 'Auto-renewal' : 'No renewal'}
                                    </UnstyledButton>
                                ))}
                            </div>
                        }
                        price={autoRenew ? '$29.90' : '$39.90'}
                        billing={autoRenew ? 'Renews every month' : 'No automatic renewal'}
                        features={['2,000 credits per day', '20 generations per day', autoRenew ? 'While subscribed' : 'For one calendar month']}
                        plan={autoRenew ? 'monthly_pro_auto' : 'monthly_pro_once'}
                        action={autoRenew ? 'Subscribe Now' : 'Buy One Month'}
                        actionClass={`${berry} shadow-[0_8px_24px_rgba(228,19,162,0.25)] hover:brightness-95`}
                    />
                    <PricingCard
                        {...checkout}
                        lifetime
                        className="bg-gradient-to-br from-amber-50/80 to-orange-50/80 border-amber-200 shadow-[0_4px_20px_rgba(251,191,36,0.1)]"
                        icon="🏆" title="Lifetime Pro"
                        terms="For a busy inbox"
                        price="$188" billing="One-time purchase"
                        features={['5,000 credits per day', '50 generations per day', 'Daily credits for life']}
                        plan="lifetime_pro" action="Get Lifetime Access"
                        actionClass="bg-gradient-to-r from-amber-400 to-orange-400 text-amber-950 shadow-[0_8px_24px_rgba(251,146,60,0.3)] hover:brightness-95"
                    />
                </div>
                <p className="my-4 text-sm text-center text-gray-700">
                    Daily credits are used before permanent credits. They reset at midnight UTC and don’t roll over.
                </p>
                <div className="flex items-start gap-3 rounded-2xl bg-white/90 border border-pink-100 p-4 text-sm text-gray-700">
                    <Puzzle size={20} aria-hidden="true" className="shrink-0 text-[#ab0b76]" />
                    <div>
                        <h3 className="font-semibold text-gray-900 mb-1">Chrome extension{listing ? '' : ' (coming soon)'}</h3>
                        <p>Use the same account and credits on the website and in Chrome with any plan. Draft and insert replies in Gmail, Outlook on the web, LinkedIn, WhatsApp Web and Slack. You send each reply yourself.</p>
                    </div>
                </div>
            </motion.div>
        </div>
    )
})

export default PricingModal
