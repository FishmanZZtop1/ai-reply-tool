import { Accordion, Anchor, Button } from '@mantine/core'
import { ChevronDown } from 'lucide-react'
import { FAQ, FINAL_CTA } from '../content/homepageCopy'

export default function FAQSection() {
    return (
        <>
            <section className="reply-guide reply-faq" aria-labelledby="reply-faq">
                <h2 id="reply-faq">{FAQ.heading}</h2>
                <Accordion multiple order={3} transitionDuration={0} keepMountedMode="display-none"
                    chevron={<ChevronDown size={20} aria-hidden="true" />} chevronSize={20}>
                    {FAQ.items.map(({ title, text, link }, index) => (
                        <Accordion.Item key={title} value={`question-${index}`}>
                            <Accordion.Control>{title}</Accordion.Control>
                            <Accordion.Panel>
                                {text}
                                {link && <> <Anchor href={link.href}>{link.label}</Anchor></>}
                            </Accordion.Panel>
                        </Accordion.Item>
                    ))}
                </Accordion>
            </section>
            <section className="reply-guide reply-cta" aria-labelledby="reply-cta">
                <h2 id="reply-cta">{FINAL_CTA.heading}</h2>
                <p>{FINAL_CTA.text}</p>
                <Button component="a" href="#generator">{FINAL_CTA.action}</Button>
            </section>
        </>
    )
}
