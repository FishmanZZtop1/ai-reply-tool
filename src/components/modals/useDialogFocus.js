import { useLayoutEffect } from 'react'
import { useFocusTrap } from '@mantine/hooks'

export function useDialogFocus(isOpen, onClose) {
    const ref = useFocusTrap(isOpen)

    // App unmounts the dialog on close, so there is no later closed render.
    useLayoutEffect(() => {
        if (!isOpen) return
        const opener = document.activeElement
        return () => {
            if (opener?.isConnected) opener.focus({ preventScroll: true })
        }
    }, [isOpen])

    return {
        ref,
        role: 'dialog',
        'aria-modal': true,
        tabIndex: -1,
        onKeyDown(event) {
            if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.defaultPrevented) return
            event.preventDefault()
            event.stopPropagation()
            onClose()
        },
    }
}
