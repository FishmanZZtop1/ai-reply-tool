import { useEffect, useRef, useState } from 'react'
import { Anchor, Button } from '@mantine/core'
import { Copy, ExternalLink, MessageSquareReply, Puzzle } from 'lucide-react'
import { EXTENSION, chromeStoreUrl } from '../content/homepageCopy'
import { ReplyButton, ReplyInput } from './ReplyControls'

const examples = {
    Gmail: ['Could you send the slides before our call?', 'Of course. I’ll send the slides by noon so you have time to review them.'],
    Outlook: ['Can we move the design review to Friday?', 'Friday works for me. Would 10 am suit the rest of the team?'],
    LinkedIn: ['Are you open to a quick chat about our team?', 'Thanks for reaching out. Could you share the role description before we set up a call?'],
    'WhatsApp Web': ['Can we meet at 7 instead?', 'Sure, see you at 7! Same café as last time?'],
    Slack: ['Is the new build ready to test?', 'Almost. I’ll post the link here once the last check finishes.'],
}

export default function ExtensionPreview() {
    const listing = chromeStoreUrl(import.meta.env.VITE_CHROME_WEB_STORE_URL)
    const [site, setSite] = useState('Gmail')
    const [edits, setEdits] = useState({})
    const [inserted, setInserted] = useState('')
    const [notice, setNotice] = useState('')
    const revision = useRef(0)
    const [message, sample] = examples[site]
    const draft = edits[site] ?? sample
    const empty = !draft.trim()

    useEffect(() => {
        if (window.location.hash === '#chrome-extension') {
            document.getElementById('chrome-extension')?.scrollIntoView()
        }
    }, [])

    function resetFeedback() {
        revision.current++
        setNotice('')
        setInserted('')
    }

    async function copy() {
        const id = ++revision.current
        try {
            await navigator.clipboard.writeText(draft)
            if (id === revision.current) setNotice('Copied to clipboard.')
        } catch {
            if (id === revision.current) setNotice('Copy unavailable. Select the draft and copy it manually.')
        }
    }

    return (
        <section id="chrome-extension" className="reply-guide" aria-labelledby="extension-heading">
            <div className="reply-extension">
                <div>
                    <Puzzle size={28} aria-hidden="true" />
                    <h2 id="extension-heading">{EXTENSION.heading}</h2>
                    <p>{EXTENSION.text}</p>
                </div>
                {listing ? (
                    <Button component="a" href={listing} target="_blank" rel="noopener noreferrer"
                        rightSection={<ExternalLink size={18} aria-hidden="true" />}>
                        {EXTENSION.action}
                    </Button>
                ) : <Button disabled>{EXTENSION.pending}</Button>}
            </div>
            <div className="reply-example reply-preview mt-4">
                <h3>Try a sample conversation</h3>
                <p>Choose an app, edit the sample draft and insert it here. This preview uses no credits and sends nothing.</p>
                <div className="flex flex-wrap gap-3 my-5" role="group" aria-label="Sample app">
                    {Object.keys(examples).map(name => (
                        <ReplyButton key={name} aria-pressed={site === name} onClick={() => {
                            if (name !== site) { resetFeedback(); setSite(name) }
                        }}>{name}</ReplyButton>
                    ))}
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                    <div aria-live="polite" className="min-w-0">
                        <p className="example-message"><strong>{site} message</strong>{message}</p>
                        {inserted && <p tabIndex={0} className="example-reply mt-3 max-h-52 overflow-auto"><strong>Inserted in the preview</strong>{inserted}</p>}
                    </div>
                    <div className="min-w-0">
                        <ReplyInput label="Sample draft" value={draft} maxLength={1200} resize="none"
                            onChange={event => {
                                resetFeedback()
                                setEdits({ ...edits, [site]: event.currentTarget.value })
                            }} />
                        <div className="flex flex-wrap gap-3 mt-4">
                            <ReplyButton disabled={empty} onClick={copy}
                                leftSection={<Copy size={17} aria-hidden="true" />}>Copy</ReplyButton>
                            <ReplyButton kind="generate" disabled={empty} onClick={() => {
                                revision.current++
                                setInserted(draft)
                                setNotice('Inserted here. Nothing was sent.')
                            }} leftSection={<MessageSquareReply size={18} aria-hidden="true" />}>Insert</ReplyButton>
                        </div>
                        <p role="status" className="min-h-6 mt-2 text-sm">{empty ? 'Enter a draft to copy or insert.' : notice}</p>
                    </div>
                </div>
                <p className="mt-4">The website and Chrome extension share one account and credit balance. Generating or rewriting a reply costs 100 credits.</p>
                <div className="flex flex-wrap gap-x-6">
                    <Anchor href="#generator">Try your own message in the generator</Anchor>
                    <Anchor href="#extension-pricing">Compare plans</Anchor>
                </div>
            </div>
        </section>
    )
}
