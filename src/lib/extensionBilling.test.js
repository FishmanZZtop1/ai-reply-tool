import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extensionPlan, rememberPlan, takePlan } from './extensionBilling'

describe('extension checkout selection', () => {
    const state = new Map()
    beforeEach(() => {
        vi.useFakeTimers()
        state.clear()
        vi.stubGlobal('window', { sessionStorage: {
            getItem: key => state.get(key), setItem: (key, value) => state.set(key, value),
            removeItem: key => state.delete(key),
        } })
    })
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

    it('only targets fixed plan fragments', () => {
        expect(extensionPlan('#extension-subscribe')).toBe('monthly_pro_auto')
        expect(extensionPlan('#extension-credits')).toBe('credit_pack_starter')
        expect(extensionPlan('#extension-pricing')).toBe('')
        expect(extensionPlan('#extension-credits?url=https://invalid.example')).toBe('')
    })
    it.each(['monthly_pro_once', 'monthly_pro_auto', 'credit_pack_starter', 'lifetime_pro'])(
        'restores %s only once without retaining payment details', plan => {
            rememberPlan(plan)
            expect(takePlan()).toBe(plan)
            expect(takePlan()).toBe('')
            expect(state.size).toBe(0)
        })
    it('clears cancellation, stale selections and unknown values', () => {
        rememberPlan('monthly_pro_once')
        rememberPlan(null)
        expect(takePlan()).toBe('')
        rememberPlan('credit_pack_starter')
        vi.advanceTimersByTime(900000)
        expect(takePlan()).toBe('')
        rememberPlan('https://invalid.example')
        expect(takePlan()).toBe('')
        expect(state.size).toBe(0)
    })
    it('tolerates storage failures and invalid JSON', () => {
        rememberPlan('monthly_pro_auto')
        state.set([...state.keys()][0], 'invalid')
        expect(takePlan()).toBe('')
        vi.stubGlobal('window', { get sessionStorage() { throw new Error('blocked') } })
        expect(() => rememberPlan('monthly_pro_once')).not.toThrow()
        expect(takePlan()).toBe('')
    })
})
