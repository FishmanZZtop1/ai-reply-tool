import './homepage.css'
import { Anchor } from '@mantine/core'
import { pages } from '../content/replyPages'
import FAQSection from './FAQSection'

export function RelatedTools({ current }) {
    return (
        <nav className="reply-guide reply-related" aria-labelledby="related-tools">
            <h2 id="related-tools">Related tools, templates and guides</h2>
            <div className="grid sm:grid-cols-2 gap-x-6">
                {current && <Anchor href="/">AI Response Generator</Anchor>}
                {pages.filter(page => page !== current).map(({ path, heading }) =>
                    <Anchor key={path} href={path}>{heading}</Anchor>)}
            </div>
        </nav>
    )
}

export default function ReplyPage({ page }) {
    const { exampleTitle, message, note, replies, tip, faq, scene } = page
    return (
        <>
            <article id="features-section" className="reply-guide">
                <h2>{exampleTitle}</h2>
                <p className="reply-examples-intro">Illustrative drafts. Check the details before you send yours.</p>
                <div className="reply-example">
                    {message && <p className="example-message"><strong>Received message</strong>{message}</p>}
                    {note && <p className="mt-4"><strong>Additional notes</strong>{note}</p>}
                    <div className="example-replies">
                        {replies.map(([label, text]) => <p className="example-reply" key={label}><strong>{label}</strong>{text}</p>)}
                    </div>
                    <p className="mt-6">{tip}</p>
                    <div className="flex flex-wrap gap-x-6">
                        <Anchor href={scene ? '#generator' : '/#generator'}>Write your own reply</Anchor>
                        <Anchor href="#extension-pricing">Compare plans</Anchor>
                    </div>
                </div>
            </article>
            <FAQSection questions={faq} />
            <RelatedTools current={page} />
        </>
    )
}
