import { ActionIcon } from '@mantine/core'
import { motion, useReducedMotion } from 'framer-motion'
import { ReplyButton } from '../src/components/ReplyControls'
import logo from '../public/logo-text.svg?inline'

export function Mark({ size = 32 }) {
    return <img aria-hidden="true" alt="" width={size} height={size} src={logo} />
}

export default function Toolbar({ onOpen, inline }) {
    const reduced = useReducedMotion()
    function activate(event) { onOpen(event.currentTarget) }
    return inline ?
        <ReplyButton kind="inline" leftSection={<Mark size={21}/>} onClick={activate}>AI Reply</ReplyButton> :
        <ActionIcon size={46} variant="transparent" className="art-launch" title="Quick reply"
            aria-label="Open quick reply" component={motion.button} onClick={activate}
            whileHover={reduced ? undefined : { scale: 1.05, x: -2 }}
            whileTap={reduced ? undefined : { scale: .95 }}
            transition={{ type:'spring', stiffness:400, damping:25 }}><Mark size={40}/></ActionIcon>
}
