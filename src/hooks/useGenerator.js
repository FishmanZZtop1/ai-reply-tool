import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, apiGet, apiPost } from '../lib/apiClient'
import { buildGenerationPrompt } from '../features/generation/promptCompiler'
import { validateGenerationInput } from '../features/generation/schema'

const GENERATION_TIMEOUT_MS = 25000
const STATUS_POLL_INTERVAL_MS = 1800
const STATUS_POLL_ATTEMPTS = 16
const HISTORY_STORAGE_KEY = 'ai_reply_history_entries_v1'
const HISTORY_LIMIT = 50

function createIdempotencyKey() {
    return crypto.randomUUID()
}

function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms)
    })
}

function normalizeReplyItem(reply, fallbackIdPrefix, index) {
    if (reply && typeof reply === 'object') {
        const text = String(reply.text || '').trim()
        if (!text) {
            return null
        }

        return {
            id: String(reply.id || `${fallbackIdPrefix}-${index}`),
            text,
        }
    }

    const text = String(reply || '').trim()
    if (!text) {
        return null
    }

    return {
        id: `${fallbackIdPrefix}-${index}`,
        text,
    }
}

function normalizeHistoryEntries(rawEntries) {
    if (!Array.isArray(rawEntries)) {
        return []
    }

    return rawEntries
        .map((entry) => {
            if (!entry || typeof entry !== 'object') {
                return null
            }

            const requestId = String(entry.requestId || '').trim()
            if (!requestId) {
                return null
            }

            const title = String(entry.title || '').trim() || "Message You're Replying To"
            const fallbackIdPrefix = requestId
            const replies = Array.isArray(entry.replies)
                ? entry.replies
                    .map((reply, index) => normalizeReplyItem(reply, fallbackIdPrefix, index))
                    .filter(Boolean)
                : []

            if (replies.length === 0) {
                return null
            }

            return {
                requestId,
                title,
                replies,
                createdAt: String(entry.createdAt || new Date().toISOString()),
            }
        })
        .filter(Boolean)
        .slice(0, HISTORY_LIMIT)
}

function loadHistoryEntries() {
    if (typeof window === 'undefined') {
        return []
    }

    try {
        const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY)
        if (!raw) {
            return []
        }

        return normalizeHistoryEntries(JSON.parse(raw))
    } catch {
        return []
    }
}

function persistHistoryEntries(entries) {
    if (typeof window === 'undefined') {
        return
    }

    try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, HISTORY_LIMIT)))
    } catch {
        // Ignore storage errors in restricted contexts.
    }
}

function mapReplies(payload) {
    const requestId = payload?.request_id || createIdempotencyKey()
    const replies = Array.isArray(payload?.replies) ? payload.replies : []

    return replies.map((text, index) => ({
        id: `${requestId}-${index}`,
        text,
    }))
}

async function pollGenerationStatus(idempotencyKey, expectedUserId) {
    for (let attempt = 0; attempt < STATUS_POLL_ATTEMPTS; attempt += 1) {
        try {
            const statusPayload = await apiGet('generation-status', {
                timeoutMs: 10000,
                expectedUserId,
                queryParams: {
                    idempotency_key: idempotencyKey,
                },
            })

            if (statusPayload?.status === 'success') {
                return { status: 'success', payload: statusPayload }
            }

            if (statusPayload?.status === 'failed') {
                return { status: 'failed', payload: statusPayload }
            }
        } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
                // The request row may not be visible yet; keep polling.
            } else if (error instanceof ApiError && error.status === 401) {
                throw error
            }
        }

        if (attempt + 1 < STATUS_POLL_ATTEMPTS) await sleep(STATUS_POLL_INTERVAL_MS)
    }

    return { status: 'pending', payload: null }
}

function buildRequest(config) {
    return buildGenerationPrompt({
        message: config.message,
        notes: config.notes,
        options: {
            scene: config.scene,
            role: config.role,
            style: config.style === 'custom'
                ? String(config.styleCustom || '').trim()
                : config.style,
            length: config.length,
            emoji: config.emoji,
            sceneCustom: config.sceneCustom,
            roleCustom: config.roleCustom,
        },
        variations: config.variations,
        language: 'auto',
    })
}

function requestIdentity(userId, request) {
    return JSON.stringify([userId, request])
}

export function useGenerator({ onSuccess, userId }) {
    const pending = useRef(new Map())
    const active = useRef(false)
    const currentUser = useRef(userId)
    useEffect(() => { currentUser.current = userId }, [userId])
    const isPending = useCallback(config => {
        const { request } = buildRequest(config)
        return pending.current.has(requestIdentity(userId, request))
    }, [userId])

    const [results, setResults] = useState([])
    const [historyEntries, setHistoryEntries] = useState(() => loadHistoryEntries())
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        persistHistoryEntries(historyEntries)
    }, [historyEntries])

    const clearResults = useCallback(() => {
        setResults([])
        setError('')
    }, [])

    const commitGenerationSuccess = useCallback(async (payload, messageTitle) => {
        const mapped = mapReplies(payload)
        setResults(mapped)

        const requestId = String(payload?.request_id || createIdempotencyKey())
        const title = String(messageTitle || '').trim() || "Message You're Replying To"

        setHistoryEntries((previous) => {
            const alreadyExists = previous.some((entry) => entry.requestId === requestId)
            if (alreadyExists) {
                return previous
            }

            const nextEntry = {
                requestId,
                title,
                replies: mapped,
                createdAt: new Date().toISOString(),
            }
            return [nextEntry, ...previous].slice(0, HISTORY_LIMIT)
        })

        if (onSuccess) {
            await onSuccess(payload)
        }

        return payload
    }, [onSuccess])

    const generateReplies = useCallback(async (config) => {
        if (active.current) return null
        const { request, systemInstruction, userPrompt } = buildRequest(config)
        const validation = validateGenerationInput(request)
        if (!validation.ok) {
            setError(validation.reason)
            return null
        }

        const identity = requestIdentity(userId, request)
        const previousKey = pending.current.get(identity)
        const key = previousKey ?? createIdempotencyKey()
        active.current = true
        setIsLoading(true)
        setError('')

        try {
            let result
            if (!previousKey) {
                try {
                    result = await apiPost('generate-reply', {
                        ...request, systemInstruction, userPrompt, idempotency_key: key,
                    }, { timeoutMs: GENERATION_TIMEOUT_MS, expectedUserId: userId })
                } catch (error) {
                    // The server may have received the POST even if the response was lost.
                    if (!['request_timeout', 'network_error'].includes(error.code)
                        && !(error.status >= 500 && error.code === 'request_failed')) throw error
                }
            }

            if (!result || result.status === 'running') {
                pending.current.set(identity, key)
                const polled = await pollGenerationStatus(key, userId)
                if (polled.status === 'pending') {
                    throw new ApiError('Your reply may still be processing. Generate again with the same input to check this request.', {
                        status: 408, code: 'generation_timeout_pending',
                    })
                }
                result = polled.payload
            }
            if (currentUser.current !== userId) {
                pending.current.set(identity, key)
                return null
            }
            pending.current.delete(identity)
            if (result.status === 'failed' || !result.replies?.length) {
                throw new ApiError(result.error || 'Generation failed. Please try again.', {
                    status: 502, code: result.code || 'generation_failed',
                })
            }
            return await commitGenerationSuccess(result, request.message)
        } catch (error) {
            if (currentUser.current === userId) setError(error.message)
            return null
        } finally {
            active.current = false
            setIsLoading(false)
        }
    }, [commitGenerationSuccess, userId])

    return useMemo(() => ({
        results,
        historyEntries,
        isLoading,
        error,
        clearResults,
        generateReplies,
        isPending,
    }), [clearResults, error, generateReplies, historyEntries, isLoading, isPending, results])
}
