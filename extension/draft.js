import { GENERATION_LIMITS } from '../src/features/generation/schema'

export function initialDraft(kind, message) {
    const email = kind === 'email'
    return {
        message, thinking: 'auto', variations: 3, notes: '',
        options: {
            scene: email ? 'Work Email' : 'Social Chat', role: email ? 'Colleague' : 'Friend',
            style: email ? 'Professional' : 'Friendly', length: 'Shorter', emoji: false,
        },
    }
}

export function prepareDraft(form, previous, edit) {
    const notes = edit.trim()
        ? [form.notes.trim(), `Revise this draft: ${previous}`, `Requested edit: ${edit.trim()}`].filter(Boolean).join('\n')
        : form.notes
    if (!form.message.trim()) throw new Error('Paste the message you want to reply to.')
    if (form.message.length > GENERATION_LIMITS.messageMax) throw new Error('Shorten the message to 6,000 characters.')
    if (notes.length > GENERATION_LIMITS.notesMax) throw new Error('Shorten the draft or instructions to fit 1,200 characters together.')
    return { ...form, notes, idempotency_key: crypto.randomUUID() }
}
