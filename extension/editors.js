// Match only known compose surfaces. A generic editable textbox can be a title or search field.
const outlook = {
    kind: 'email',
    editor: '[role="textbox"]:is([aria-label^="Message body" i], [aria-label="邮件正文"], [data-lexical-editor][aria-multiline="true"][aria-label="Body" i])',
    scope: '[data-convid], [data-conversation-id], [data-app-section="ReadingPane"], [role="dialog"]',
    message: '[id^="UniqueMessageBody"], [aria-label="Message body" i], [data-testid="message-body"]',
}
const adapters = new Map([
    ['mail.google.com', {
        kind: 'email',
        editor: '[role="textbox"]:is(.Am.Al.editable, [g_editable="true"], [aria-label="Message Body" i])',
        scope: '[data-thread-id], .nH.if, [role="dialog"]',
        message: '.a3s',
    }],
    ['outlook.live.com', outlook],
    ['outlook.office.com', outlook],
    ['outlook.office365.com', outlook],
    ['www.linkedin.com', {
        kind: 'chat',
        editor: '.msg-form__contenteditable, .msg-form [role="textbox"]',
        scope: '.msg-overlay-conversation-bubble, .msg-thread, .msg-convo-wrapper, [data-conversation-id]',
        message: '.msg-s-event-listitem__body',
    }],
    ['web.whatsapp.com', {
        kind: 'chat',
        editor: ':is(#main, [data-testid="conversation-panel-wrapper"]) footer [role="textbox"]',
        scope: '#main, [data-testid="conversation-panel-wrapper"]',
        recipient: 'header [title]',
        message: ':is(.message-in, .message-out) .selectable-text',
    }],
    ['app.slack.com', {
        kind: 'chat',
        editor: '.ql-editor[data-qa="message_input"], :is([data-qa="message_input"], [data-qa="thread_message_input"], .p-message_input) :is(.ql-editor, [role="textbox"])',
        scope: '[data-qa="thread_view"], .p-threads_view, .p-workspace__primary_view, [data-channel-id]',
        message: '[data-qa="message-text"], .c-message_kit__text',
    }],
])

export function editorAdapter(hostname) {
    return adapters.get(hostname)
}

const ignored = '[inert], [hidden], [aria-hidden="true"], [role="search"], [role="searchbox"], [data-ai-reply-host]'
const protectedContent = 'blockquote, .gmail_quote, .gmail_signature, #Signature, #divRplyFwdMsg, [data-testid="quoted-message"]'
const incoming = '[data-is-self="false"], [data-is-incoming="true"], .msg-s-event-listitem--other, .message-in'
const outgoing = '[data-is-self="true"], [data-is-incoming="false"], .msg-s-event-listitem--self, .message-out'
const identityAttributes = ['data-thread-id', 'data-conversation-id', 'data-convid', 'data-channel-id']
const identitySelector = identityAttributes.map(name => `[${name}]`).join(', ')

function visible(element) {
    return !element.closest(ignored) && element.getClientRects().length > 0 &&
        element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
}

function writable(editor) {
    return editor.isConnected && editor.isContentEditable && !editor.parentElement?.isContentEditable &&
        !editor.closest('[aria-disabled="true"], [aria-readonly="true"], [disabled]') &&
        !/^(search|subject|title)\b/i.test(editor.getAttribute('aria-label') || '') &&
        visible(editor) && editor.offsetWidth > 0 && editor.offsetHeight > 0
}

function messageText(element) {
    if (!element.querySelector(protectedContent)) return element.innerText.trim()
    // Read visible text around quoted history without changing the page or its selection.
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const parts = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement
        if (parent && !parent.closest(protectedContent) && visible(parent)) parts.push(node.textContent)
    }
    return parts.join(' ').trim()
}

// Never called during discovery. No evidence of sender or conversation means manual input.
function lastIncoming(scope, adapter) {
    if (!scope) return ''
    const messages = scope.querySelectorAll(adapter.message)
    for (let i = messages.length - 1; i >= 0; i--) {
        const message = messages[i]
        if (message.closest(adapter.scope) !== scope || message.closest(outgoing) ||
            message.closest(protectedContent) || message.closest('[contenteditable]') || !visible(message)) continue
        return message.closest(incoming) ? messageText(message) : ''
    }
    return ''
}

function insertDraft(editor, text, current, kind) {
    if (typeof text !== 'string' || !text.trim() || !current()) return false
    editor.focus({ preventScroll: true })
    if (document.activeElement !== editor || !current()) return false

    const before = editor.textContent
    const suffix = before.trim() ? (kind === 'email' ? '\n\n' : '\n') : ''
    const value = text + suffix
    const selection = document.getSelection()
    if (!selection) return false
    selection.collapse(editor, 0)

    // Chrome's insertText keeps undo and dispatches input without synthesizing Enter or paste.
    // A signature at offset zero must not become the insertion point.
    const leading = editor.firstElementChild
    if (leading?.matches(protectedContent) || leading?.querySelector(protectedContent)) {
        const options = { inputType: 'insertText', data: value, bubbles: true, composed: true }
        if (!editor.dispatchEvent(new InputEvent('beforeinput', { ...options, cancelable: true })) || !current()) return false
        const block = document.createElement('div')
        for (const line of text.split(/\r?\n/)) {
            if (block.hasChildNodes()) block.append(document.createElement('br'))
            block.append(line)
        }
        editor.prepend(block)
        selection.collapse(block, block.childNodes.length)
        editor.dispatchEvent(new InputEvent('input', options))
    } else {
        if (!document.execCommand('insertText', false, value)) return false
    }
    return editor.isConnected && editor.textContent !== before
}

function identity(editor, scope, adapter) {
    const owner = editor.closest(identitySelector)
    // WhatsApp can reuse both URL and editor when the conversation changes.
    const recipient = adapter.recipient && scope?.querySelector(adapter.recipient)?.title
    return JSON.stringify([location.href, recipient, ...identityAttributes.map(name => owner?.getAttribute(name))])
}

// The caller owns the shadow tree and invokes getMessage/insert solely from explicit user actions.
export function watchEditors(onMount) {
    const adapter = editorAdapter(location.hostname)
    if (!adapter || location.protocol !== 'https:') return () => {}
    const mounted = new Map()
    let frame

    const scan = () => {
        frame = undefined
        for (const [editor, binding] of mounted) {
            if (binding.current()) continue
            mounted.delete(editor)
            binding.unmount?.()
            binding.host.remove()
        }
        for (const editor of document.querySelectorAll(adapter.editor)) {
            if (mounted.has(editor) || !writable(editor)) continue
            const scope = editor.closest(adapter.scope)
            const key = identity(editor, scope, adapter)
            const host = document.createElement('div')
            host.dataset.aiReplyHost = ''
            editor.after(host)
            const current = () => mounted.get(editor)?.host === host && host.isConnected &&
                host.parentNode === editor.parentNode && identity(editor, scope, adapter) === key &&
                editor.closest(adapter.scope) === scope && editor.matches(adapter.editor) && writable(editor)
            const binding = { host, current }
            mounted.set(editor, binding)
            binding.unmount = onMount({
                host, editor, kind: adapter.kind,
                getMessage: () => current() ? lastIncoming(scope, adapter) : '',
                insert: text => insertDraft(editor, text, current, adapter.kind),
            })
        }
    }

    function schedule() {
        frame ??= requestAnimationFrame(scan)
    }
    const observer = new MutationObserver(schedule)
    observer.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['contenteditable', 'aria-label', 'aria-hidden', 'aria-disabled', 'aria-readonly',
            'role', 'class', 'style', 'id', 'title', 'data-testid', 'hidden', 'inert', 'disabled', 'data-qa', 'g_editable', ...identityAttributes],
    })
    const navigation = 'navigation' in window && window.navigation instanceof EventTarget ? window.navigation : null
    window.addEventListener('resize', schedule)
    window.addEventListener('hashchange', schedule)
    navigation?.addEventListener('currententrychange', schedule)
    scan()
    return () => {
        observer.disconnect()
        window.removeEventListener('resize', schedule)
        window.removeEventListener('hashchange', schedule)
        navigation?.removeEventListener('currententrychange', schedule)
        cancelAnimationFrame(frame)
        for (const { host, unmount } of mounted.values()) {
            unmount?.()
            host.remove()
        }
        mounted.clear()
    }
}
