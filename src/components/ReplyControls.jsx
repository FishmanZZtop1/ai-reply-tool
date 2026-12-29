import { Button, Switch, Textarea } from '@mantine/core'
import { motion, useReducedMotion } from 'framer-motion'
import { Sparkle } from 'lucide-react'

const spring = { type: 'spring', stiffness: 400, damping: 25 }

export function ReplyButton({ kind = 'chip', children, ...props }) {
    const reduced = useReducedMotion()
    const primary = kind === 'generate'
    const login = kind === 'login'
    const selected = props['aria-pressed']
    const shadow = primary ? '0 12px 32px rgba(228,19,162,.45)'
        : login ? '0 8px 24px rgba(228,19,162,.4)'
            : selected ? '0 8px 28px rgba(228,19,162,.45), 0 0 0 3px rgba(228,19,162,.2)'
                : '0 6px 20px rgba(0,0,0,.08)'
    const animate = !reduced && !props.disabled
    return (
        <Button
            component={motion.button}
            className={`reply-button reply-${kind}`}
            whileHover={animate ? { scale: primary ? 1.02 : 1.05, y: login ? 0 : -2, boxShadow: shadow } : undefined}
            whileTap={animate ? { scale: primary ? 0.98 : 0.95 } : undefined}
            transition={spring}
            {...props}
        >
            {children}
        </Button>
    )
}

export function ReplyInput({ notes, ...props }) {
    return <Textarea className={notes ? 'reply-input reply-notes' : 'reply-input'} {...props} />
}

export function GenerateButton({ disabled, loading, onClick, children = 'Generate Reply Now' }) {
    const reduced = useReducedMotion()
    return (
        <ReplyButton kind="generate" fullWidth disabled={disabled} aria-busy={loading}
            leftSection={!loading && <Sparkle size={16} fill="currentColor" aria-hidden="true" />}
            onClick={onClick}>
            {loading ? <>
                <span className="reply-loading-label">Generating replies…</span>
                <span aria-hidden="true" className="reply-loading-dots">
                    {[0, 1, 2].map(index => <motion.span key={index}
                        animate={reduced ? undefined : { y: [0, -4, 0] }}
                        transition={{ repeat: Infinity, duration: 0.6, delay: index * 0.1 }} />)}
                </span>
            </> : children}
        </ReplyButton>
    )
}

export function EmojiSwitch({ checked, onChange, disabled }) {
    return <Switch disabled={disabled} withThumbIndicator={false} className="reply-switch" checked={checked} onChange={onChange}
        label={<span>Use Emoji <span aria-hidden="true">😊</span></span>} />
}
