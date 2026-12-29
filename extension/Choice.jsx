import { Select } from '@mantine/core'
import { ReplyButton } from '../src/components/ReplyControls'
import { optionLabel } from '../src/features/generation/options'

export function Choice({ label, items, value, onChange, disabled, dropdown }) {
    const options = items.map(item => typeof item === 'string'
        ? { label: item, value: optionLabel(item) } : item)
    if (dropdown) return <Select label={label} value={value} data={options} disabled={disabled}
        onChange={next => next && onChange(next)} maxDropdownHeight={182}/>
    return <fieldset className="reply-choices" disabled={disabled}>
        <legend>{label}</legend>
        <div className="art-chips">
            {options.map(item => <ReplyButton key={item.value} aria-label={typeof items[0] === 'string' ? item.value : item.label}
                aria-pressed={value === item.value} disabled={disabled} onClick={() => onChange(item.value)}>
                {item.label}
            </ReplyButton>)}
        </div>
    </fieldset>
}
