import { describe, expect, it, vi } from 'vitest'
import { editorAdapter, watchEditors } from './editors'
import { HOSTS } from './hosts'

describe('editor discovery boundaries', () => {
    it('has a matching editor for every allowed extension host', () => {
        expect(HOSTS.every(host => editorAdapter(host))).toBe(true)
    })

    it.each([
        ['mail.google.com', 'email'],
        ['outlook.office.com', 'email'],
        ['outlook.office365.com', 'email'],
        ['outlook.live.com', 'email'],
        ['app.slack.com', 'chat'],
        ['www.linkedin.com', 'chat'],
        ['web.whatsapp.com', 'chat'],
    ])('recognizes %s', (hostname, kind) => {
        expect(editorAdapter(hostname)?.kind).toBe(kind)
    })

    it.each(['mail.google.com.example.org', 'linkedin.com', 'example.slack.com', 'constructor', ''])(
        'does not activate on %s', hostname => {
            expect(editorAdapter(hostname)).toBeUndefined()
        },
    )

    it('does not inspect non-HTTPS host pages', () => {
        vi.stubGlobal('location', { protocol: 'http:', hostname: 'mail.google.com' })
        try {
            const onMount = vi.fn()
            const stop = watchEditors(onMount)
            stop()
            expect(onMount).not.toHaveBeenCalled()
        } finally {
            vi.unstubAllGlobals()
        }
    })
})
