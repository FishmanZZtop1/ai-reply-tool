import { Button } from '@mantine/core'
import { ArrowUpRight, Coins, Crown } from 'lucide-react'

export function BillingActions({ onOpen }) {
    return (
        <div className="art-billing" role="group" aria-label="Plans and credits">
            {[
                ['subscribe', Crown, 'Subscribe', 'Pro · $29.90/mo'],
                ['credits', Coins, 'Buy credits', '2,000 · $9.99 once'],
            ].map(([target, Icon, title, detail]) => (
                <Button key={target} variant="light" className="art-offer"
                    leftSection={<Icon size={16} aria-hidden="true" />}
                    rightSection={<ArrowUpRight size={15} aria-hidden="true" />}
                    onClick={() => onOpen(target)}>
                    <span>{title}<small>{detail}</small></span>
                </Button>
            ))}
        </div>
    )
}
