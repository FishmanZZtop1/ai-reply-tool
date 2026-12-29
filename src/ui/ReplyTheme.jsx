import { createTheme, MantineProvider, Button, Textarea, Select, ActionIcon, TextInput, Switch, Accordion } from '@mantine/core'

const field = { radius: 'md', size: 'sm' }
const theme = createTheme({
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    colors: { berry: ['#fff3fa','#fce3f3','#fac5e8','#f789d3','#f355be','#e413a2','#be1087','#ab0b76','#920861','#790550'] },
    primaryColor: 'berry',
    primaryShade: 7,
    defaultRadius: 'md',
    radius: { md: '12px' },
    respectReducedMotion: true,
    components: {
        Button: Button.extend({ defaultProps: { radius: 'md', type: 'button' } }),
        ActionIcon: ActionIcon.extend({ defaultProps: { radius: 'md', size: 36, variant: 'subtle', type: 'button' } }),
        Select: Select.extend({ defaultProps: {
            ...field, allowDeselect: false, checkIconPosition: 'right', maxDropdownHeight: 200,
            comboboxProps: { withinPortal: false, transitionProps: { duration: 0 } },
        } }),
        Textarea: Textarea.extend({ defaultProps: { ...field, resize: 'none' } }),
        TextInput: TextInput.extend({ defaultProps: field }),
        Accordion: Accordion.extend({ defaultProps: { transitionDuration: 0 } }),
        Switch: Switch.extend({ defaultProps: { size: 'sm' } }),
    },
})

const isolatedScheme = { get: () => 'light', set() {}, subscribe() {}, unsubscribe() {}, clear() {} }

export function ReplyTheme({ children, host }) {
    const isolated = host ? {
        getRootElement: () => host,
        cssVariablesSelector: ':host',
        colorSchemeManager: isolatedScheme,
    } : {}
    return <MantineProvider theme={theme} forceColorScheme="light" {...isolated}>{children}</MantineProvider>
}
