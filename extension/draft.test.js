import { describe, expect, it } from 'vitest'
import { initialDraft, prepareDraft } from './draft'

describe('Draft controls', () => {
    it('preserves preferences, isolates refinement and starts a fresh request', () => {
        const form = { ...initialDraft('email', 'When can we meet?'), notes: 'Friday', thinking: 'quick' }
        const original = prepareDraft(form, '', '')
        const next = prepareDraft(form, 'How about Friday?', 'More formal')
        expect(next).toMatchObject({ ...form, notes: 'Friday\nRevise this draft: How about Friday?\nRequested edit: More formal' })
        expect(original.idempotency_key).not.toBe(next.idempotency_key)
        expect(form.notes).toBe('Friday')
    })

    it('prevents empty and oversized drafts before sending them', () => {
        const form = initialDraft('chat', 'Hello')
        expect(() => prepareDraft({ ...form, message: '   ' }, '', '')).toThrow(/Paste/)
        expect(() => prepareDraft({ ...form, message: 'a'.repeat(6001) }, '', '')).toThrow(/6,000/)
        expect(() => prepareDraft(form, 'a'.repeat(1200), 'Improve')).toThrow(/1,200/)
    })
})
