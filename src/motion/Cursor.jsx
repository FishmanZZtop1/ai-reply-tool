import { useEffect } from 'react'
import { useMediaQuery } from '@mantine/hooks'
import { motion, useSpring } from 'framer-motion'

const trail = { stiffness: 80, damping: 20, mass: 0.2 }

function CursorGlow() {
    const x = useSpring(0, trail)
    const y = useSpring(0, trail)
    const opacity = useSpring(0, { stiffness: 200, damping: 25 })

    useEffect(() => {
        let visible = false
        const hide = () => {
            visible = false
            opacity.set(0)
        }
        const move = event => {
            if (event.pointerType !== 'mouse') {
                hide()
                return
            }
            if (!visible) {
                x.jump(event.clientX)
                y.jump(event.clientY)
                opacity.set(1)
                visible = true
                return
            }
            x.set(event.clientX)
            y.set(event.clientY)
        }
        window.addEventListener('pointermove', move)
        document.documentElement.addEventListener('pointerleave', hide)
        window.addEventListener('blur', hide)
        return () => {
            window.removeEventListener('pointermove', move)
            document.documentElement.removeEventListener('pointerleave', hide)
            window.removeEventListener('blur', hide)
        }
    }, [x, y, opacity])

    // Between SimpleBackground (-10) and page content, never above text or controls.
    return (
        <motion.div
            aria-hidden="true"
            className="fixed top-0 left-0 pointer-events-none rounded-full w-12 h-12"
            style={{
                zIndex: -1,
                x, y, opacity,
                translateX: '-50%',
                translateY: '-50%',
                background: 'radial-gradient(circle, rgba(255,255,255,.55), rgba(228,19,162,.08) 38%, transparent 70%)',
            }}
        />
    )
}

export function CustomCursor() {
    const enabled = useMediaQuery('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    return enabled ? <CursorGlow /> : null
}
