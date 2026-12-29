import { escapeHtml as escape, renderRelatedLinks } from '../src/content/homepageCopy.js'
import { pageMetadata } from '../src/content/replyPages.js'

export function renderPageHtml(shell, page) {
    const { title, description, url } = pageMetadata(page)
    const { heading, exampleTitle, message, note, tip, replies, faq, scene } = page
    const schema = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', name: heading, url, description })
    const article = [
        '<article id="prerendered-home"><a href="/">AI Reply Tool</a>',
        `<h1>${escape(heading)}</h1><p>${escape(description)}</p>`,
        scene && '<p id="generator">Enable JavaScript to generate your own replies.</p>',
        `<h2>${escape(exampleTitle)}</h2><p>Illustrative drafts. Check the details before you send yours.</p>`,
        message && `<p><strong>Received message</strong> ${escape(message)}</p>`,
        note && `<p><strong>Additional notes</strong> ${escape(note)}</p>`,
        ...replies.map(([name, text]) => `<h3>${escape(name)}</h3><p>${escape(text)}</p>`),
        `<p>${escape(tip)}</p><a href="${scene ? '' : '/'}#generator">Write your own reply</a>`,
        '<h2>Frequently asked questions</h2>',
        ...faq.map(([q, a]) => `<h3>${escape(q)}</h3><p>${escape(a)}</p>`),
        renderRelatedLinks(page),
        '</article>',
    ].filter(Boolean).join('')

    return shell.replace(/<title>.*?<\/title>/, () => `<title>${escape(title)}</title>`)
        .replace(/<link rel="canonical" href="[^"]*"/, () => `<link rel="canonical" href="${url}"`)
        .replace(/(<meta (?:name|property)="((?:og:|twitter:)?(?:title|description)|og:url)"\s+content=")[^"]*/g,
            (_, prefix, key) => prefix + escape(key === 'og:url' ? url : key.endsWith('title') ? title : description))
        .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">${schema}</script>`)
        .replace(/<!--homepage-prerender-start-->[\s\S]*?<!--homepage-prerender-end-->/, () => article)
}
