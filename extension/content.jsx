import { createRoot } from 'react-dom/client'
import Toolbar from './Toolbar'
import baseCss from '@mantine/core/styles.css?inline'
import controls from '../src/components/reply-controls.css?inline'
import css from './panel.css?inline'
import { ReplyTheme } from '../src/ui/ReplyTheme'
import { watchEditors } from './editors'
import Panel from './Panel'

const runtime = globalThis.chrome.runtime
const bindings = new Set()
let lastFocused
let open
let serial = 0

// A single shared stylesheet, including Mantine's variables, stays inside each
// closed root. No host document resets, injected scripts or page messages.
const sheet = new CSSStyleSheet()
sheet.replaceSync([baseCss, controls, css].join('\n'))
function mount(host) {
    const shadow = host.attachShadow({ mode: 'closed', delegatesFocus: true })
    shadow.adoptedStyleSheets = [sheet]
    const root = createRoot(shadow)
    // Document-level outside-click handlers cannot see through a closed root.
    // Keep editor shortcuts and option presses within this UI.
    for (const name of ['mousedown', 'touchstart', 'keydown', 'keyup', 'keypress', 'beforeinput', 'input', 'click', 'paste', 'copy']) {
        shadow.addEventListener(name, event => event.stopPropagation())
    }
    shadow.addEventListener('click', event => {
        // Mantine commits its highlighted option with .click() on Enter.
        // That local selection is safe; retain trusted input for all actions.
        if (!event.isTrusted && !event.target.closest?.('[data-combobox-option]')) event.stopImmediatePropagation()
    }, true)
    return { render: view => root.render(<ReplyTheme host={host}>
        <div data-mantine-color-scheme="light" className="art" lang="en" dir="ltr">{view}</div>
    </ReplyTheme>), unmount: () => root.unmount() }
}

const dock = document.createElement('div')
dock.dataset.aiReplyDock = ''
document.body.append(dock)
const ui = mount(dock)

function render() {
    const session = open
    ui.render(session ? <Panel key={session.id} initialMode={session.mode} incoming={session.incoming}
        binding={session.binding} close={inserted => dismiss(session, inserted)} /> :
        <Toolbar onOpen={toggleQuick}/>)
}

function dismiss(session, inserted) {
    if (session !== open) return
    open = null
    render()
    if (!inserted) requestAnimationFrame(() => {
        if (session.trigger?.isConnected) session.trigger.focus({ preventScroll: true })
        else dock.focus({ preventScroll: true })
    })
}

function start(mode, binding, trigger) {
    open = { id: ++serial, mode, binding, trigger, incoming: mode === 'full' ? binding.getMessage() : '' }
    render()
}

function toggleQuick(trigger) {
    if (open) return dismiss(open)
    const binding = bindings.has(lastFocused) ? lastFocused : bindings.size === 1 ? [...bindings][0] : null
    start('quick', binding, trigger)
}

function onMessage(message, sender, respond) {
    if (sender.id === runtime.id && !sender.tab && message.type === 'toggleSidebar') {
        toggleQuick()
        respond({ ok: true })
    }
}
if (!globalThis.chrome.extension.inIncognitoContext) {
    runtime.onMessage.addListener(onMessage)
    render()
    const stop = watchEditors(binding => {
        const { host, editor } = binding
        const button = mount(host)
        const focused = () => { lastFocused = binding }
        bindings.add(binding)
        editor.addEventListener('focus', focused)
        button.render(<Toolbar inline onOpen={trigger => {
            focused()
            if (open?.binding === binding) dismiss(open)
            else start('full', binding, trigger)
        }}/>)
        return () => {
            bindings.delete(binding)
            if (lastFocused === binding) lastFocused = null
            editor.removeEventListener('focus', focused)
            button.unmount()
        }
    })
    window.addEventListener('pagehide', event => {
        if (event.persisted) { open = null; render(); return }
        runtime.onMessage.removeListener(onMessage)
        stop()
        ui.unmount()
        dock.remove()
    })
}
