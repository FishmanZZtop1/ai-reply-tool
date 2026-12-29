import { useEffect, useState } from 'react'
import { ActionIcon, Anchor, Modal } from '@mantine/core'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, Copy, History } from 'lucide-react'
import { GENERATION_LIMITS } from '../features/generation/schema'
import { springs } from '../motion/config'
import { GenerateButton, ReplyButton, ReplyInput } from './ReplyControls'

const iconMotion = {
    component: motion.button,
    whileHover: { scale: 1.1 },
    whileTap: { scale: .9 },
    transition: { type: 'spring', stiffness: 400, damping: 25 },
}

export default function ContentPanel({
    signedIn, config, onConfigChange, onGenerate, isLoading, results, errorMessage, historyEntries = [],
}) {
    const [page, setPage] = useState(0)
    const [direction, setDirection] = useState(0)
    const [copyStatus, setCopyStatus] = useState('')
    const [showHistory, setShowHistory] = useState(false)
    const reply = results[page]
    const canGenerate = Boolean(config.message?.trim() || config.notes?.trim()) && !isLoading
    const goTo = next => {
        setDirection(Math.sign(next - page))
        setPage(next)
        setCopyStatus('')
    }
    useEffect(() => {
        if (copyStatus !== 'Copied') return
        const timer = setTimeout(() => setCopyStatus(''), 2000)
        return () => clearTimeout(timer)
    }, [copyStatus])

    async function copy() {
        try {
            await navigator.clipboard.writeText(reply.text)
            setCopyStatus('Copied')
        } catch {
            setCopyStatus('Select the draft and copy it manually.')
        }
    }

    return (
        <div className="reply-fields">
            <ReplyInput label="Message you’re replying to" id="generator" maxLength={GENERATION_LIMITS.messageMax}
                value={config.message} onChange={event => onConfigChange({ ...config, message: event.currentTarget.value })}
                placeholder="Paste the email, text, or conversation you want to reply to..." />
            <ReplyInput label="Additional notes (optional)" notes maxLength={GENERATION_LIMITS.notesMax}
                value={config.notes} onChange={event => onConfigChange({ ...config, notes: event.currentTarget.value })}
                placeholder="Add any details you want your reply to include..." />
            <div>
                <GenerateButton disabled={!canGenerate} loading={isLoading} onClick={() => { goTo(0); onGenerate(config) }}>
                    Generate Reply
                </GenerateButton>
                <p className="mt-3 text-sm text-gray-600" role="status">{isLoading ? 'Drafting your reply. Keep this tab open.' :
                    signedIn ? 'Each generation costs 100 credits for up to 5 drafts.' :
                    'Sign in to generate. New accounts get 5 free generations. Each generation costs 100 credits for up to 5 drafts.'}</p>
            </div>
            {errorMessage && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm px-4 py-3">
                    {errorMessage}
                </p>
            )}
            {reply && (
                <section aria-label="Generated replies" className="space-y-4">
                    <div className="relative" aria-live="polite">
                        <AnimatePresence mode="popLayout">
                            <motion.div key={reply.id} className="reply-result"
                                initial={{ opacity: 0, x: 20 * direction, y: direction ? 0 : 20 }}
                                animate={{ opacity: 1, x: 0, y: 0 }}
                                exit={{ opacity: 0 }} transition={{ type: 'spring', ...springs.snappy }}>
                                <p>{reply.text}</p>
                            </motion.div>
                        </AnimatePresence>
                        <ActionIcon {...iconMotion} aria-label="Copy generated reply" className="reply-copy" onClick={copy}>
                            {copyStatus === 'Copied' ? <Check size={16} className="text-emerald-700" /> : <Copy size={16} />}
                        </ActionIcon>
                        <small role="status">{copyStatus}</small>
                    </div>
                    {results.length > 1 && (
                        <div className="flex items-center justify-center gap-4">
                            <ActionIcon {...iconMotion} size={40} radius="xl" aria-label="Show previous generated reply"
                                disabled={page === 0} onClick={() => goTo(page - 1)}><ArrowLeft size={18}/></ActionIcon>
                            <span className="text-sm text-gray-600 font-medium min-w-[60px] text-center">
                                {page + 1} / {results.length}
                            </span>
                            <ActionIcon {...iconMotion} size={40} radius="xl" aria-label="Show next generated reply"
                                disabled={page === results.length - 1} onClick={() => goTo(page + 1)}><ArrowRight size={18}/></ActionIcon>
                        </div>
                    )}
                </section>
            )}
            <div className="reply-storage">
                <p>History stays in this browser. Generated drafts are also saved on the server. <Anchor c="berry.8" size="sm" href="/privacy-policy.html">Privacy policy</Anchor></p>
                <ReplyButton leftSection={<History size={16}/>} onClick={() => setShowHistory(true)}>History</ReplyButton>
            </div>
            <Modal zIndex={1200} opened={showHistory} onClose={() => setShowHistory(false)} title="Reply history" centered
                closeButtonProps={{ 'aria-label': 'Close history modal' }} size={672} radius={24} padding="lg"
                overlayProps={{ backgroundOpacity: .3, blur: 8 }} transitionProps={{ transition: 'slide-up', duration: 180 }}>
                <p className="text-sm text-gray-600 mb-4 truncate">{config.message.trim() || 'Message you’re replying to'}</p>
                {historyEntries.length === 0 ? (
                    <p className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-6 text-sm text-gray-600">
                        No drafts yet. Generate a reply to start your history.
                    </p>
                ) : historyEntries.map(entry => (
                    <section className="space-y-3 mb-5" key={entry.requestId}>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-600 truncate">
                            {entry.title || 'Original message'}
                        </h3>
                        {entry.replies.map(item => <p className="reply-result" key={item.id}>{item.text}</p>)}
                    </section>
                ))}
            </Modal>
        </div>
    )
}
