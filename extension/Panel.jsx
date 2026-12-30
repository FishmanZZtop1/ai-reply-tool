import { useEffect, useRef, useState } from 'react'
import { ActionIcon, Button } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Coins, Copy, History,
    Maximize2, Minimize2, Reply, RotateCcw, Trash2, X } from 'lucide-react'
import { initialDraft, prepareDraft } from './draft'
import { GENERATION_LIMITS } from '../src/features/generation/schema'
import { fallbackOptions } from '../src/features/generation/options'
import { EmojiSwitch, GenerateButton, ReplyButton, ReplyInput } from '../src/components/ReplyControls'
import { fadeInUp } from '../src/motion/config'
import { Choice } from './Choice'
import { Mark } from './Toolbar'
import { BillingActions } from './BillingActions'

const thinkingOptions = [
    { value: 'auto', label: 'Auto' }, { value: 'quick', label: 'Quick' }, { value: 'deep', label: 'Deep' },
]

async function request(type, input) {
    try {
        const result = await globalThis.chrome.runtime.sendMessage({ type, input })
        if (result) return result
    } catch { /* The extension might have been updated with this tab still open. */ }
    return { ok: false, pending: type === 'generate' || type === 'check', error: 'Refresh this page to reconnect AI Reply Tool.' }
}

function Tool({ label, icon: Icon, onClick, ...props }) {
    return <ActionIcon title={label} aria-label={label} onClick={onClick} {...props}><Icon size={17}/></ActionIcon>
}

function DraftHistory({ entries, restore, clear, back }) {
    const [confirm, setConfirm] = useState(false)
    const backControl = useRef(null)
    useEffect(() => {
        backControl.current?.focus({ preventScroll: true })
    }, [entries])
    return <section className="art-history">
        <div className="art-row">
            <Button ref={backControl} variant="subtle" leftSection={<ChevronLeft size={16}/>} onClick={back}>Back</Button>
            <h3>Reply history</h3>
            {entries.length > 0 && <Tool label="Clear history" icon={Trash2} onClick={() => setConfirm(true)}/>}
        </div>
        {confirm && <div className="art-confirm">
            <p>Delete this account’s extension history on this device?</p>
            <div className="art-row"><Button variant="default" onClick={() => setConfirm(false)}>Cancel</Button>
                <Button color="red.9" onClick={() => { setConfirm(false); clear() }}>Delete drafts</Button></div>
        </div>}
        {entries.length ? <p>Up to 20 recent generations on this device. Open one to review it before inserting.</p>
            : <p>No drafts yet. Your last 20 generations will appear here.</p>}
        {entries.map(item => <Button key={item.id} variant="default" className="art-entry" onClick={() => restore(item)}>
            <span><strong>{item.message}</strong><small>{new Date(item.createdAt).toLocaleString()} · {item.replies.length} draft{item.replies.length > 1 && 's'}</small></span>
            <ChevronRight size={17}/>
        </Button>)}
    </section>
}

export default function Panel({ binding, initialMode, incoming, close }) {
    const [compact, setCompact] = useState(initialMode === 'quick')
    const [form, setForm] = useState(() => initialDraft(binding?.kind, incoming))
    const [drafts, setDrafts] = useState([])
    const [page, setPage] = useState(0)
    const [needsLogin, setNeedsLogin] = useState(false)
    const reduced = useReducedMotion()
    const narrow = useMediaQuery('(max-width: 770px)')
    const stacked = compact || narrow
    const [edit, setEdit] = useState('')
    const [status, setStatus] = useState('')
    const [error, setError] = useState('')
    const [outOfCredits, setOutOfCredits] = useState(false)
    const [busy, setBusy] = useState(false)
    const [pending, setPending] = useState(null)
    const [copied, setCopied] = useState('')
    const [history, setHistory] = useState(null)
    const [signedIn, setSignedIn] = useState(null)
    const [settings, setSettings] = useState(true)
    const focus = useRef(null)
    const panel = useRef(null)
    const active = useRef(false)
    const current = drafts[page] || ''
    const update = change => setForm(old => ({ ...old, ...change }))
    const option = change => update({ options: { ...form.options, ...change } })
    const resetFeedback = () => { setCopied(''); setError(''); setStatus(''); setOutOfCredits(false) }

    async function openBilling(destination) {
        const result = await request(destination)
        if (!result.ok) setError(result.error)
    }

    useEffect(() => {
        let alive = true
        focus.current?.focus({ preventScroll: true })
        async function account() {
            const result = await request('account')
            if (!alive) return
            setSignedIn(!!result.signedIn)
            setNeedsLogin(!!result.needsLogin)
            if (!result.ok) setError(result.error)
            setHistory(null)
        }
        account()
        window.addEventListener('focus', account)
        return () => { alive = false; window.removeEventListener('focus', account) }
    }, [])

    useEffect(() => {
        if (error) panel.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' })
    }, [error])

    function showDrafts(replies) {
        setDrafts(replies)
        setPage(0)
        setEdit('')
        setSettings(false)
        setHistory(null)
        if (panel.current) panel.current.scrollTop = 0
        focusReply()
    }

    async function generate() {
        if (active.current) return
        resetFeedback()
        if (needsLogin) {
            const result = await request('login')
            if (!result.ok) setError(result.error)
            return
        }
        try {
            const input = pending || prepareDraft(form, current, edit)
            panel.current?.focus({ preventScroll: true })
            active.current = true
            setBusy(true)
            const result = await request(pending ? 'check' : 'generate', input)
            setPending(result.pending || result.code === 'generation_pending' ? input : null)
            if (!result.ok) {
                setOutOfCredits(result.code === 'insufficient_credits')
                if (result.code === 'auth_required') { setNeedsLogin(true); setSignedIn(false) }
                setError(result.error)
                return
            }
            setSignedIn(true)
            showDrafts(result.replies)
            setStatus(result.historySaved === false ? 'Draft ready. History could not be saved.' :
                Number.isFinite(result.remainingCredits) ? `${result.remainingCredits} credits left` : 'Draft ready')
        } catch (e) { setError(e.message) }
        finally { active.current = false; setBusy(false) }
    }

    function closeHistory() {
        setHistory(null)
        panel.current?.querySelector('[aria-label="Reply history"]')?.focus({ preventScroll: true })
    }

    function focusReply() {
        requestAnimationFrame(() => {
            const reply = panel.current?.querySelector('.art-result textarea')
            reply?.focus({ preventScroll: true })
            reply?.scrollIntoView({ block: 'nearest' })
        })
    }

    async function showHistory(type = 'history') {
        resetFeedback()
        const result = await request(type)
        if (result.ok) { setSignedIn(true); setNeedsLogin(false); setHistory(result.history); if (panel.current) panel.current.scrollTop = 0 }
        else if (result.code === 'auth_required') { setNeedsLogin(true); setSignedIn(false); setError(result.error) }
        else { setHistory(null); setError(result.error) }
    }

    async function copy(text, kind) {
        resetFeedback()
        try {
            await navigator.clipboard.writeText(text)
            setCopied(kind)
            setStatus('Copied to clipboard')
        } catch { setError('Copy is unavailable. Select the draft and copy it manually.') }
    }

    function insert(text) {
        resetFeedback()
        if (!binding?.insert(text)) {
            setError('The original reply box changed. Copy your draft or reopen it from the right conversation.')
            return
        }
        close(true)
    }

    function keyDown(event) {
        if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) {
            if (event.target.getAttribute('role') === 'combobox' && event.target.getAttribute('aria-expanded') === 'true') return
            event.preventDefault()
            if (history) closeHistory()
            else close()
        }
    }

    const locked = busy || !!pending
    const setMessage = event => {
        update({ message: event.currentTarget.value })
        if (error) setError('')
    }
    const message = <ReplyInput ref={focus} label="Their message" placeholder="Paste or type the message you received…"
        value={form.message} disabled={locked} dir="auto" onChange={setMessage}
        error={form.message.length > GENERATION_LIMITS.messageMax && 'Shorten to 6,000 characters.'}/>
    const thinking = <Choice label="Thinking time" items={thinkingOptions} value={form.thinking} disabled={locked}
        onChange={thinking => update({ thinking })}/>
    const preferences = <div className="art-settings">
        {!compact && <Choice label="Reply scene" dropdown disabled={locked} items={fallbackOptions.scenes}
            value={form.options.scene} onChange={scene => option({ scene })}/>}
        <div className="art-people">
            <Choice label="Who sent this" items={fallbackOptions.roles} dropdown={stacked} value={form.options.role}
                disabled={locked} onChange={role => option({ role })}/>
            <Choice label="Reply tone" items={fallbackOptions.styles} dropdown={stacked} value={form.options.style}
                disabled={locked} onChange={style => option({ style })}/>
        </div>
        {stacked && thinking}
        <div className="art-more">
            <Choice label="Length" disabled={locked} items={['Shorter','Longer']} value={form.options.length}
                onChange={length => option({ length })}/>
            {!compact && <Choice label="Drafts" disabled={locked} items={['1','3','5']}
                value={String(form.variations)} onChange={n => update({ variations: Number(n) })}/>}
        </div>
        {!compact && <EmojiSwitch disabled={locked} checked={form.options.emoji}
            onChange={event => option({ emoji: event.currentTarget.checked })}/>}
    </div>
    const notes = !compact && <ReplyInput notes label="Additional notes (optional)" value={form.notes} disabled={locked}
        placeholder="What should the reply include?" maxLength={1200} onChange={event => update({ notes: event.currentTarget.value })}/>
    const submit = <div className="art-submit">
        <GenerateButton loading={busy} disabled={busy || signedIn === null ||
            (!needsLogin && !pending && (!form.message.trim() || form.message.length > GENERATION_LIMITS.messageMax))}
            onClick={generate}>
            {needsLogin ? 'Sign in to generate' : pending ? 'Check request' : edit.trim() ? 'Improve draft' : 'Generate Reply'}
        </GenerateButton>
        <p className="art-help">{busy ? 'Preparing drafts… Find completed replies in History.' :
            pending ? 'Check the existing request without spending more credits.' :
                needsLogin ? 'Sign in on AI Reply Tool, then return here.' :
                    '100 credits per generation. You review and send.'}</p>
        {pending && !busy && <Button variant="subtle" onClick={() => { setPending(null); resetFeedback() }}>Stop checking</Button>}
    </div>
    const controls = <div className="art-composer reply-composer">
        {stacked && message}
        {preferences}
        <div className="art-writing">
            {!stacked && message}
            {notes}
            {!stacked && thinking}
            {submit}
        </div>
    </div>
    return <div className="art-anchor">
    <motion.section ref={panel} tabIndex={-1} role="dialog" aria-label={compact ? 'Quick reply' : 'AI Reply Tool'}
        variants={fadeInUp} initial={reduced ? false : 'hidden'} animate="visible" onKeyDown={keyDown}
        className={`art-panel ${compact ? 'art-quick' : 'art-full'} ${stacked ? 'art-stack' : ''}`}>

        <header className="art-row art-title">
            <Mark/>
            <div className="art-grow"><h2>{compact ? 'Quick reply' : 'AI Reply Tool'}</h2>
                <span>{signedIn === null ? 'Checking account…' : signedIn ? 'Signed in' : needsLogin ? 'Sign in to generate' : 'AI Reply Tool account'}</span></div>
            <Tool label="Reply history" icon={History} disabled={locked} onClick={() => history ? closeHistory() : showHistory()}/>
            <Tool label={compact ? 'Expand editor' : 'Quick reply'} icon={compact ? Maximize2 : Minimize2} onClick={() => setCompact(!compact)}/>
            <Tool label="Close assistant" icon={X} onClick={() => close()}/>
        </header>
        <BillingActions onOpen={openBilling}/>
        {history ? <DraftHistory entries={history} back={closeHistory} clear={() => showHistory('clearHistory')}
            restore={item => { resetFeedback(); setForm({ ...item.input, notes: item.input.notes || '' }); showDrafts(item.replies) }}/> :
            <>
                {drafts.length > 0 && <div className="art-row">
                    <h3 className="art-grow">Reply draft</h3>
                    <Tool label="Previous draft" icon={ChevronLeft} disabled={!page || locked} onClick={() => { resetFeedback(); setPage(page - 1) }}/>
                    <strong aria-live="polite">{page + 1} / {drafts.length}</strong>
                    <Tool label="Next draft" icon={ChevronRight} disabled={page + 1 === drafts.length || locked} onClick={() => { resetFeedback(); setPage(page + 1) }}/>
                </div>}
                {drafts.length > 0 && <Button variant="default" className="art-summary" aria-expanded={settings}
                    onClick={() => {
                        if (settings) focusReply()
                        setSettings(!settings)
                    }}>{settings ? 'Back to draft' : `${form.options.style} · ${form.options.length} · Edit settings`}</Button>}
                {settings && controls}
                {drafts.length > 0 && <>
                    <div className="art-result">
                        <section className="art-draft">
                            <ReplyInput label="Your reply" autosize minRows={compact ? 4 : 7} maxRows={compact ? 9 : 13} dir="auto" value={current} disabled={busy}
                                onChange={event => {
                                    const next = event.currentTarget.value
                                    setDrafts(drafts.map((text, i) => i === page ? next : text))
                                    setCopied('')
                                }}/>
                            <div className="art-row">
                                <ReplyButton disabled={!current.trim()} leftSection={copied === 'draft' ? <Check size={16}/> : <Copy size={16}/>}
                                    onClick={() => copy(current, 'draft')}>Copy</ReplyButton>
                                <Tool label="Regenerate for 100 credits" icon={RotateCcw} onClick={generate} disabled={locked}/>
                                {binding && <ReplyButton kind="login" disabled={busy || !current.trim()} leftSection={<Reply size={17}/>} onClick={() => insert(current)}>Insert</ReplyButton>}
                            </div>
                        </section>
                    </div>
                    <ReplyInput notes aria-label="Improve this draft" disabled={locked} placeholder="Tell us how to improve this draft…"
                        value={edit} onChange={event => setEdit(event.currentTarget.value)}/>
                    {!settings && (edit.trim() || locked || needsLogin) && submit}
                </>}
            </>}
        {error && <div role="alert" className="art-error">
            {error}
            {outOfCredits && <Button variant="white" leftSection={<Coins size={16} aria-hidden="true"/>}
                onClick={() => openBilling('credits')}>Buy credits</Button>}
        </div>}
        <div className="art-status" role="status">{status}</div>
    </motion.section>
    </div>
}
