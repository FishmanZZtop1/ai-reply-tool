import { corsHeaders } from '../_shared/cors.ts'
import { requireUser } from '../_shared/auth.ts'
import { createAdminClient } from '../_shared/supabase.ts'
import { errorResponse, getClientIp, jsonResponse, readJsonBody } from '../_shared/http.ts'
import { inferLanguageFromMessage } from '../_shared/language.ts'
import { resolveReplyPreferences, type ReplyEffort } from '../_shared/reply-preferences.ts'

type GenerateRequest = {
  message?: string
  notes?: string
  language?: string
  thinking?: string
  idempotency_key?: string
  variations?: number
  options?: {
    scene?: string
    role?: string
    style?: string
    length?: string
    emoji?: boolean
    sceneCustom?: string
    roleCustom?: string
  }
}

type WalletSnapshot = {
  timed_credits: number
  permanent_credits: number
  total_credits: number
}

const MODEL_ERROR_MESSAGE = 'The reply service is temporarily unavailable. Please try again in a few minutes.'
const CREDITS_PER_REQUEST = 100
const MESSAGE_MAX = 6000
const NOTES_MAX = 1200
const IDEMPOTENCY_KEY_MAX = 96
const OPENAI_TIMEOUT_MS = Math.min(45000, Math.max(1000, Number(Deno.env.get('OPENAI_TIMEOUT_MS')) || 25000))

function normalizeString(value: unknown, maxLength: number) {
  if (typeof value !== 'string') {
    return ''
  }

  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLength)
}

function normalizeInput(payload: GenerateRequest) {
  const message = normalizeString(payload.message, MESSAGE_MAX)
  const notes = normalizeString(payload.notes || '', NOTES_MAX)
  const language = normalizeString(payload.language || 'auto', 20) || 'auto'
  const idempotencyKey = normalizeString(payload.idempotency_key || '', IDEMPOTENCY_KEY_MAX)

  const rawVariations = Number.parseInt(String(payload.variations ?? 3), 10)
  const variations = Math.min(5, Math.max(1, Number.isFinite(rawVariations) ? rawVariations : 3))

  return {
    message,
    notes,
    language,
    thinking: payload.thinking,
    idempotencyKey,
    variations,
    options: {
      scene: normalizeString(payload.options?.scene || '', 120),
      role: normalizeString(payload.options?.role || '', 120),
      style: normalizeString(payload.options?.style || '', 120),
      length: normalizeString(payload.options?.length || 'Shorter', 40),
      emoji: Boolean(payload.options?.emoji),
      sceneCustom: normalizeString(payload.options?.sceneCustom || '', 120),
      roleCustom: normalizeString(payload.options?.roleCustom || '', 120),
    },
  }
}

function resolveOption(primary: string, custom: string) {
  if (primary === 'custom') {
    return custom || 'Not specified'
  }
  return primary || custom || 'Not specified'
}

function mapLanguageLabel(languageCode: string) {
  switch (languageCode) {
    case 'zh':
    case 'zh-cn':
    case 'zh-hans':
      return 'Chinese (Simplified)'
    case 'zh-tw':
    case 'zh-hk':
    case 'zh-hant':
      return 'Chinese (Traditional)'
    case 'ja':
      return 'Japanese'
    case 'ko':
      return 'Korean'
    case 'en':
      return 'English'
    case 'ru':
      return 'Russian'
    case 'ar':
      return 'Arabic'
    case 'hi':
      return 'Hindi'
    default:
      return languageCode
  }
}

function buildPrompt(input: ReturnType<typeof normalizeInput>, effectiveLanguage: string) {
  const scene = resolveOption(input.options.scene, input.options.sceneCustom)
  const role = resolveOption(input.options.role, input.options.roleCustom)
  const hasOriginalMessage = Boolean(input.message)
  const originalMessage = hasOriginalMessage
    ? input.message
    : '[No original message provided. Use Writer Intent Notes as the primary context.]'

  const optionPayload = {
    scene,
    role,
    style: input.options.style || 'Friendly',
    length: input.options.length || 'Shorter',
    emoji: input.options.emoji,
    language_requested: input.language,
    language_effective: effectiveLanguage,
    language_policy: 'follow_original_message',
    message_source: hasOriginalMessage ? 'message' : 'notes_only',
    variations: input.variations,
  }

  return [
    'You are an assistant specialized in writing practical message replies.',
    'You must follow every provided option exactly and never ignore options.',
    'You write the final message that will be sent from the writer/user to the recipient (the sender of Original Message).',
    'Never respond to the writer as an assistant. Do not output helper/meta wording.',
    `Return exactly ${input.variations} replies and ensure each reply is meaningfully different.`,
    'Return strict JSON only: {"replies": ["..."]}. Never output markdown or extra keys.',
    '',
    `Selected Options JSON:\n${JSON.stringify(optionPayload, null, 2)}`,
    '',
    `Original Message:\n${originalMessage}`,
    '',
    `Writer Intent Notes (internal guidance, not to be answered literally):\n${input.notes || 'None'}`,
    '',
    'Output requirements:',
    `- Output language MUST be ${mapLanguageLabel(effectiveLanguage)}.`,
    '- Do not mix multiple languages unless the original message intentionally mixes them.',
    '- The reply text must directly address the recipient of Original Message.',
    '- Additional Notes describe intent/style constraints. Convert them into recipient-facing reply content.',
    '- If Original Message is missing, treat Additional Notes as the primary intent and generate direct send-ready replies.',
    '- Never output assistant/meta phrases such as "I can help you..." / "I will help you..." / "我会帮你...".',
    '- Keep tone and role alignment precise.',
    '- Respect length preference (Shorter/Longer).',
    '- If emoji=false, do not include emoji.',
    '- If emoji=true, use emojis only when natural and minimal.',
    '- Return plain reply text only; do not add numbering or bullet prefixes.',
    '- Avoid policy or safety commentary unless explicitly requested by user input.',
  ].join('\n')
}

function isAssistantMetaReply(reply: string) {
  if (!reply) return false

  const englishPatterns = [
    /\b(as an ai|as your ai|ai assistant)\b/i,
    /\bi\s*(can|will|'ll)\s*help you\s*(reply|draft|write|respond)\b/i,
    /\blet me help you\s*(reply|draft|write|respond)\b/i,
  ]

  const chinesePatterns = [
    /作为.?ai/i,
    /我(会|可以|能)(帮|替)你(回复|写|请假|处理|生成)/,
    /我来(帮|替)你(回复|写|请假|处理|生成)/,
  ]

  return englishPatterns.some((pattern) => pattern.test(reply))
    || chinesePatterns.some((pattern) => pattern.test(reply))
}

function hasAssistantMetaReplies(replies: string[]) {
  return replies.some((reply) => isAssistantMetaReply(reply))
}

function buildPerspectiveRetryPrompt(input: ReturnType<typeof normalizeInput>, effectiveLanguage: string) {
  return [
    buildPrompt(input, effectiveLanguage),
    '',
    'CRITICAL RETRY FIX:',
    '- Your previous output sounded like assistant-to-user guidance.',
    '- Rewrite all replies as direct messages from writer to recipient.',
    '- Do not include "I can help you..." / "I will help you..." / "我会帮你..." style wording.',
  ].join('\n')
}

function parseReplies(value: unknown) {
  if (!Array.isArray(value)) {
    return [] as string[]
  }

  return value
    .map((reply) => (typeof reply === 'string' ? reply.trim() : ''))
    .filter(Boolean)
}

async function sha256(input: string) {
  const encoded = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', encoded)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function deterministicRequestId(userId: string, idempotencyKey: string) {
  const hex = await sha256(`${userId}:${idempotencyKey}`)
  const base = hex.slice(0, 32)
  return `${base.slice(0, 8)}-${base.slice(8, 12)}-4${base.slice(13, 16)}-a${base.slice(17, 20)}-${base.slice(20, 32)}`
}

type ReplyOutput = { type: string, content?: { type: string, text?: string }[] }

async function requestReplies(
  settings: { apiKey: string, model: string, effort: ReplyEffort, variations: number },
  prompt: string,
) {
  const { apiKey, model, effort, variations } = settings
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS)
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      redirect: 'error',
      signal: controller.signal,
      body: JSON.stringify({
        model, input: prompt, store: false, reasoning: { effort },
        max_output_tokens: 4096,
        text: {
          format: {
            type: 'json_schema', name: 'reply_drafts', strict: true,
            schema: {
              type: 'object', additionalProperties: false, required: ['replies'],
              properties: {
                replies: {
                  type: 'array', minItems: variations, maxItems: variations,
                  items: { type: 'string' },
                },
              },
            },
          },
        },
      }),
    })
    if (!response.ok) return []
    const payload: { status: string, output?: ReplyOutput[] } = await response.json()
    if (payload.status !== 'completed' || !Array.isArray(payload.output)) return []
    const content = payload.output.filter(item => item.type === 'message').flatMap(item => item.content ?? [])
    if (content.length !== 1 || content[0].type !== 'output_text' || !content[0].text) return []
    try {
      const drafts = JSON.parse(content[0].text)?.replies
      const replies = parseReplies(drafts)
      return replies.length === variations && drafts.length === variations ? replies : []
    } catch {
      return []
    }
  } finally {
    clearTimeout(timeout)
  }
}

async function getWalletSnapshot(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const { error: refreshError } = await admin.rpc('refresh_timed_credits', {
    p_user_id: userId,
  })

  if (refreshError) {
    throw new Error(`wallet_refresh_failed:${refreshError.message}`)
  }

  const { data: wallet, error: walletError } = await admin
    .from('wallets')
    .select('timed_credits,permanent_credits')
    .eq('user_id', userId)
    .maybeSingle()

  if (walletError) {
    throw new Error(`wallet_fetch_failed:${walletError.message}`)
  }

  const timedCredits = Number(wallet?.timed_credits ?? 0)
  const permanentCredits = Number(wallet?.permanent_credits ?? 0)

  return {
    timed_credits: timedCredits,
    permanent_credits: permanentCredits,
    total_credits: timedCredits + permanentCredits,
  } as WalletSnapshot
}

async function findGenerationChargeLedger(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  requestId: string,
) {
  return admin
    .from('credit_ledger')
    .select('id,metadata')
    .eq('user_id', userId)
    .eq('reason', 'reply_generation')
    .contains('metadata', { request_id: requestId })
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
}

async function findGenerationRefundLedger(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  requestId: string,
) {
  return admin
    .from('credit_ledger')
    .select('id,metadata')
    .eq('user_id', userId)
    .eq('reason', 'generation_refund')
    .contains('metadata', { request_id: requestId })
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
}

function asObject(value: unknown) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }

  return {}
}

function isRecoverableStatus(status: string) {
  return status !== 'success' && status !== 'running'
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return errorResponse('Method not allowed.', 405, 'method_not_allowed')
  }

  const admin = createAdminClient()
  let failOwnedRequest: (() => Promise<Response>) | undefined
  const startedAt = Date.now()

  try {
    const user = await requireUser(request)

    const body = await readJsonBody<GenerateRequest>(request)
    const input = normalizeInput(body)

    if (!input.message && !input.notes) {
      return errorResponse('Message or additional notes is required.', 400, 'validation_error')
    }

    const idempotencyKey = input.idempotencyKey || crypto.randomUUID()
    const requestId = await deterministicRequestId(user.id, idempotencyKey)

    const { data: existingEvent, error: existingEventError } = await admin
      .from('generation_events')
      .select('request_id,status,language,model,latency_ms')
      .eq('user_id', user.id)
      .eq('request_id', requestId)
      .maybeSingle()

    if (existingEventError) {
      return errorResponse(existingEventError.message, 500, 'generation_lookup_error')
    }

    if (existingEvent) {
      if (existingEvent.status === 'success') {
        const walletSnapshot = await getWalletSnapshot(admin, user.id)
        const { data: chargeRow, error: lookupError } = await findGenerationChargeLedger(admin, user.id, requestId)
        const chargeMetadata = asObject(chargeRow?.metadata)
        const replies = parseReplies(chargeMetadata.replies)

        if (lookupError || !replies.length) {
          return errorResponse('Could not load the completed reply.', 500, 'generation_lookup_error')
        }

        return jsonResponse({
          request_id: requestId,
          idempotency_key: idempotencyKey,
          status: 'success',
          replies,
          credits_charged: Number(chargeMetadata.credits_charged ?? CREDITS_PER_REQUEST),
          remaining_timed_credits: walletSnapshot.timed_credits,
          remaining_permanent_credits: walletSnapshot.permanent_credits,
          remaining_credits: walletSnapshot.total_credits,
          language: String(chargeMetadata.language || existingEvent.language || 'auto'),
          idempotent_replay: true,
        })
      }

      if (existingEvent.status === 'running') {
        return jsonResponse({
          request_id: requestId,
          idempotency_key: idempotencyKey,
          status: 'running',
        }, 202)
      }

      const { data: refundRow } = await findGenerationRefundLedger(admin, user.id, requestId)
      const refundMetadata = asObject(refundRow?.metadata)
      const errorCode = String(refundMetadata.error_code || existingEvent.status || 'generation_failed')
      const errorMessage = errorCode === 'model_error' || existingEvent.status === 'model_error'
        ? MODEL_ERROR_MESSAGE
        : String(refundMetadata.error_message || 'Previous generation request failed. Please regenerate.')

      return errorResponse(
        errorMessage,
        409,
        'request_previously_failed',
        {
          request_id: requestId,
          idempotency_key: idempotencyKey,
          status: 'failed',
          error_code: errorCode,
          can_regenerate: isRecoverableStatus(errorCode),
        },
      )
    }

    const apiKey = Deno.env.get('OPENAI_API_KEY')?.trim()
    if (!apiKey) return errorResponse(MODEL_ERROR_MESSAGE, 503, 'missing_env')

    const model = Deno.env.get('OPENAI_MODEL')?.trim() || 'gpt-5.4-mini'
    const preferences = resolveReplyPreferences(model, input.thinking)
    if (!preferences.ok) {
      return errorResponse(preferences.error, preferences.code === 'model_unavailable' ? 503 : 400, preferences.code)
    }
    const settings = { apiKey, model, effort: preferences.effort, variations: input.variations }
    const messageHash = await sha256(input.message)
    const effectiveLanguage = input.message
      ? inferLanguageFromMessage(input.message)
      : inferLanguageFromMessage(input.notes)

    const rateKey = `${user.id}:${getClientIp(request)}`
    const { data: allowed, error: rateLimitError } = await admin.rpc('enforce_rate_limit', {
      p_rate_key: rateKey,
      p_limit: 8,
      p_window_seconds: 60,
    })

    if (rateLimitError) {
      return errorResponse(rateLimitError.message, 500, 'rate_limit_error')
    }

    if (!allowed) {
      return errorResponse('Too many requests. Please retry in a minute.', 429, 'rate_limited')
    }

    const walletSnapshot = await getWalletSnapshot(admin, user.id)

    if (walletSnapshot.total_credits < CREDITS_PER_REQUEST) {
      return errorResponse('Insufficient credits.', 402, 'insufficient_credits')
    }

    const { error: insertEventError } = await admin
      .from('generation_events')
      .insert({
        user_id: user.id,
        request_id: requestId,
        message_hash: messageHash,
        input_char_count: input.message.length,
        variations: input.variations,
        language: effectiveLanguage,
        model,
        status: 'running',
      })

    if (insertEventError) {
      if (insertEventError.code === '23505') {
        return jsonResponse({
          request_id: requestId,
          idempotency_key: idempotencyKey,
          status: 'running',
        }, 202)
      }

      return errorResponse(insertEventError.message, 500, 'generation_create_error')
    }

    // Only the invocation that inserted this event may settle it. Lookups,
    // replays and duplicate inserts must never change an existing outcome.
    const ids = { request_id: requestId, idempotency_key: idempotencyKey }
    async function settle(status: string, errorMessage?: string, replies?: string[]) {
      try {
        const { data, error } = await admin.rpc('settle_generation', {
          p_user_id: user.id,
          p_request_id: requestId,
          p_status: status,
          p_latency_ms: Date.now() - startedAt,
          p_replies: replies ?? null,
          p_error_message: errorMessage ?? null,
        })
        return error ? null : data
      } catch {
        // A transport failure can also occur *after* commit.
        return null
      }
    }

    async function fail(code: string, message: string, httpStatus: number, responseCode = code) {
      const outcome = await settle(code, message) ?? await settle(code, message)
      if (outcome !== code) {
        // The reply may have committed. Keep the original key for status polling.
        return jsonResponse({ ...ids, status: 'running' }, 202)
      }
      return errorResponse(message, httpStatus, responseCode, ids)
    }
    failOwnedRequest = () => fail('internal_error', 'Unexpected error.', 500)

    const { data: consumeResult, error: consumeError } = await admin.rpc('charge_generation', {
      p_user_id: user.id,
      p_request_id: requestId,
      p_amount: CREDITS_PER_REQUEST,
      p_metadata: { ...ids, language: effectiveLanguage, variations: input.variations, source: 'generation' },
    })

    if (consumeError) {
      if (String(consumeError.message).includes('INSUFFICIENT_CREDITS')) {
        return fail('credit_consume_failed', 'Insufficient credits.', 402, 'insufficient_credits')
      }
      return fail('credit_consume_failed', 'Could not charge credits.', 500)
    }

    let replies: string[]
    try {
      replies = await requestReplies(settings, buildPrompt(input, effectiveLanguage))
      if (!replies.length) return fail('model_error', MODEL_ERROR_MESSAGE, 502)
      if (hasAssistantMetaReplies(replies)) {
        replies = await requestReplies(settings, buildPerspectiveRetryPrompt(input, effectiveLanguage))
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return fail('model_timeout', 'Model request timed out. Please retry.', 504)
      }
      throw error
    }
    if (!replies.length || hasAssistantMetaReplies(replies)) {
      return fail('invalid_perspective', 'Model output did not meet reply perspective requirements.', 502, 'invalid_reply_perspective')
    }

    if (await settle('success', undefined, replies) !== 'success') {
      return failOwnedRequest()
    }

    return jsonResponse({
      request_id: requestId,
      idempotency_key: idempotencyKey,
      status: 'success',
      replies,
      credits_charged: CREDITS_PER_REQUEST,
      remaining_timed_credits: Number(consumeResult?.timed_credits ?? 0),
      remaining_permanent_credits: Number(consumeResult?.permanent_credits ?? 0),
      remaining_credits: Number(consumeResult?.total_credits ?? 0),
      language: effectiveLanguage,
    })
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error('Unexpected error.')
    if (failOwnedRequest) return failOwnedRequest()

    if (error.message === 'unauthorized') {
      return errorResponse('Authentication required.', 401, 'auth_required')
    }

    if (error.message === 'invalid_json') {
      return errorResponse('Invalid JSON body.', 400, 'invalid_json')
    }

    if (String(error.message || '').startsWith('wallet_refresh_failed:')) {
      return errorResponse(error.message.replace('wallet_refresh_failed:', ''), 500, 'wallet_refresh_error')
    }

    if (String(error.message || '').startsWith('wallet_fetch_failed:')) {
      return errorResponse(error.message.replace('wallet_fetch_failed:', ''), 500, 'wallet_error')
    }

    return errorResponse(error.message || 'Unexpected error.', 500, 'internal_error')
  }
})
