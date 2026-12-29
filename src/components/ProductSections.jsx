import ExtensionPreview from './ExtensionPreview'
import HomepageArticle from './HomepageArticle'
import { AlignLeft, Copy, MessageCircle, Users } from 'lucide-react'
import { BENEFITS, CUSTOMIZATION } from '../content/homepageCopy'

const features = [MessageCircle, AlignLeft, Users, Copy]

export default function ProductSections() {
    return (
        <>
            <ExtensionPreview />
            <HomepageArticle />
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
        </>
    )
}
