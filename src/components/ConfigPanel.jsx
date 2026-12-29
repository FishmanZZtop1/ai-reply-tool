import { useRef, useState } from 'react'
import { TextInput } from '@mantine/core'
import { AnimatePresence, motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { fallbackOptions } from '../features/generation/options'
import { EmojiSwitch, ReplyButton } from './ReplyControls'

const customLimit = 120

function Choices({ label, options, value, onSelect, custom, onCustom }) {
    const [editing, setEditing] = useState(false)
    const trigger = useRef(null)
    const choice = (key, text) => (
        <ReplyButton key={key} aria-pressed={value === key}
            onClick={() => onSelect(value === key && onCustom ? '' : key)}>
            {text}
        </ReplyButton>
    )
    return (
        <fieldset className="reply-choices min-w-0">
            <legend>{label}</legend>
            <div className="flex flex-wrap gap-2">
                {options.map(option => choice(option, option.replace(/\s*[(（][^()（）]*\p{Script=Han}[^()（）]*[)）]/gu, '')))}
                {custom?.trim() && choice('custom', '✨ ' + custom.trim())}
                {onCustom && (
                    <ReplyButton ref={trigger} leftSection={<Plus size={14} aria-hidden="true" />}
                        aria-expanded={editing} aria-label={`Custom ${label}`}
                        onClick={() => setEditing(!editing)}>Custom</ReplyButton>
                )}
                <AnimatePresence>
                    {editing && (
                        <motion.div className="min-w-0 max-w-full"
                            initial={{ opacity: 0, scale: .8 }} animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: .8 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}>
                            <TextInput autoFocus radius="xl" size="md" aria-label={`Enter custom ${label}`} maxLength={customLimit}
                                placeholder="Enter custom..." value={custom}
                                onChange={event => onCustom(event.currentTarget.value)}
                                onBlur={() => setEditing(false)}
                                onKeyDown={event => {
                                    if (['Escape', 'Enter'].includes(event.key) && !event.nativeEvent.isComposing) {
                                        event.preventDefault()
                                        setEditing(false)
                                        trigger.current?.focus()
                                    }
                                }} />
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
            {onCustom && (editing || (value === 'custom' && custom.length >= customLimit)) && (
                <p className="mt-2 text-sm text-gray-600" role="status">
                    {custom.length >= customLimit
                        ? `${customLimit}-character limit reached. Only the text shown above will be used.`
                        : `${custom.length} / ${customLimit} characters`}
                </p>
            )}
        </fieldset>
    )
}

export default function ConfigPanel({ config, onConfigChange, sceneOptions, roleOptions, styleOptions }) {
    const controls = [
        ['scene', 'Reply Scene', sceneOptions || fallbackOptions.scenes],
        ['role', 'Who Sent This', roleOptions || fallbackOptions.roles],
        ['style', 'Reply Style', styleOptions || fallbackOptions.styles],
    ]
    function renderChoices([key, label, options]) {
        const customKey = `${key}Custom`
        return <Choices key={key} label={label} options={options} value={config[key]}
            onSelect={next => onConfigChange({ ...config, [key]: next })}
            custom={config[customKey]} onCustom={customKey in config ? next => onConfigChange({
                ...config, [customKey]: next,
                [key]: next.trim() ? 'custom' : config[key] === 'custom' ? '' : config[key],
            }) : undefined} />
    }

    return (
        <div className="reply-groups space-y-6">
            {controls.map(renderChoices)}
            <div className="reply-radio flex flex-wrap gap-8">
                {renderChoices(['length', 'Length', ['Shorter', 'Longer']])}
                {renderChoices(['variations', 'Variations', ['1', '3', '5']])}
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2">
                <EmojiSwitch checked={config.emoji}
                    onChange={event => onConfigChange({ ...config, emoji: event.currentTarget.checked })} />
                <AnimatePresence initial={false}>
                    {config.emoji && (
                        <motion.span className="text-xs text-[#ab0b76] bg-pink-50 px-2 py-1 rounded-full"
                            initial={{ opacity: 0, scale: .8 }} animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: .8 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}>
                            Enabled
                        </motion.span>
                    )}
                </AnimatePresence>
            </div>
        </div>
    )
}
