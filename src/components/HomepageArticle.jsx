import { HOMEPAGE_SECTIONS } from '../content/homepageCopy'

function renderSection(section, index) {
    switch (section.kind) {
        case 'h2':
            return (
                <h2 key={index} className="text-2xl sm:text-3xl font-bold text-gray-900 pt-8">
                    {section.text}
                </h2>
            )
        case 'p':
            return (
                <p key={index} className="text-base sm:text-lg leading-relaxed text-gray-600">
                    {section.text}
                </p>
            )
        case 'ul':
            return (
                <ul key={index} className="list-disc pl-6 space-y-2 text-base sm:text-lg leading-relaxed text-gray-600">
                    {section.items.map((item) => (
                        <li key={item}>{item}</li>
                    ))}
                </ul>
            )
        case 'links':
            return (
                <ul key={index} className="list-disc pl-6 space-y-2 text-base sm:text-lg leading-relaxed">
                    {section.items.map((item) => (
                        <li key={item.href}>
                            <a href={item.href} className="text-pink-600 font-medium hover:underline">
                                {item.label}
                            </a>
                        </li>
                    ))}
                </ul>
            )
        default: {
            const unknownKind = section.kind
            throw new Error(`Unknown homepage section: ${unknownKind}`)
        }
    }
}

export default function HomepageArticle() {
    return (
        <section className="homepage-article mt-24 max-w-3xl mx-auto px-4 pb-8 text-gray-700 space-y-5" aria-label="How AI Reply Tool works">
            {HOMEPAGE_SECTIONS.map((section, index) => renderSection(section, index))}
        </section>
    )
}
