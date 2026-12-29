import { Anchor } from '@mantine/core'
import { ClipboardPaste, CopyCheck, SlidersHorizontal } from 'lucide-react'
import { EXAMPLES, HOW_TO } from '../content/homepageCopy'
import './homepage.css'

const steps = [ClipboardPaste, SlidersHorizontal, CopyCheck]

function Example({ example }) {
    const { title, message, replies, link } = example
    return (
        <article className="reply-example">
            <h3>{title}</h3>
            <div className="example-message">
                <strong>Received message</strong>
                <p>{message}</p>
            </div>
            <div className="example-replies">
                {replies.map(({ tone, sender, text }) => (
                    <div className="example-reply" key={tone}>
                        <strong>{tone} reply <span>to {sender}</span></strong>
                        <p>{text}</p>
                    </div>
                ))}
            </div>
            {link && <Anchor href={link.href}>{link.label}</Anchor>}
        </article>
    )
}

export default function HomepageArticle() {
    return (
        <>
            <section className="reply-guide" aria-labelledby="how-to-reply">
                <h2 id="how-to-reply">{HOW_TO.heading}</h2>
                <ol className="reply-steps">
                    {HOW_TO.items.map(({ title, text }, index) => {
                        const Icon = steps[index]
                        return (
                            <li key={title}>
                                <Icon size={24} aria-hidden="true" />
                                <h3>{title}</h3>
                                <p>{text}</p>
                            </li>
                        )
                    })}
                </ol>
            </section>
            <section className="reply-guide" aria-labelledby="reply-examples">
                <h2 id="reply-examples">{EXAMPLES.heading}</h2>
                <p className="reply-examples-intro">{EXAMPLES.intro}</p>
                <div className="reply-examples">
                    {EXAMPLES.items.map(example => <Example key={example.title} example={example} />)}
                </div>
            </section>
        </>
    )
}
