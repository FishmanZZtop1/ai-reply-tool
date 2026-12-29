import { Button } from '@mantine/core'
import { AlignLeft, Copy, ExternalLink, MessageCircle, Puzzle, Users } from 'lucide-react'
import { BENEFITS, CUSTOMIZATION, EXTENSION, chromeStoreUrl } from '../content/homepageCopy'

const features = [MessageCircle, AlignLeft, Users, Copy]

export default function ProductSections() {
    const listing = chromeStoreUrl(import.meta.env.VITE_CHROME_WEB_STORE_URL)
    return (
        <>
            <section id="features-section" className="reply-guide" aria-labelledby="reply-customization">
                <h2 id="reply-customization">{CUSTOMIZATION.heading}</h2>
                <div className="reply-features">
                    {CUSTOMIZATION.items.map(({ title, text }, index) => {
                        const Icon = features[index]
                        return (
                            <div key={title}>
                                <Icon size={22} aria-hidden="true" />
                                <h3>{title}</h3>
                                <p>{text}</p>
                            </div>
                        )
                    })}
                </div>
            </section>
            <section className="reply-guide reply-benefits" aria-labelledby="reply-benefits">
                <h2 id="reply-benefits">{BENEFITS.heading}</h2>
                <div>
                    {BENEFITS.items.map(({ title, text }) => (
                        <div key={title}>
                            <h3>{title}</h3>
                            <p>{text}</p>
                        </div>
                    ))}
                </div>
            </section>
            <section className="reply-guide reply-extension" aria-labelledby="chrome-extension">
                <div>
                    <Puzzle size={28} aria-hidden="true" />
                    <h2 id="chrome-extension">{EXTENSION.heading}</h2>
                    <p>{EXTENSION.text}</p>
                </div>
                {listing ? (
                    <Button component="a" href={listing} target="_blank" rel="noopener noreferrer"
                        rightSection={<ExternalLink size={18} aria-hidden="true" />}>
                        {EXTENSION.action}
                    </Button>
                ) : (
                    <Button disabled>{EXTENSION.pending}</Button>
                )}
            </section>
        </>
    )
}
