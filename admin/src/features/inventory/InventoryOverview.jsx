import {
    Package,
    BookOpen,
    AlertTriangle,
    Layers,
} from 'lucide-react'

import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import { formatQuantity } from './inventory.utils.js'

import './InventoryOverview.css'

export default function InventoryOverview({ resource }) {
    if (resource.error) {
        return (
            <FeedbackState
                type="error"
                title="Inventory overview unavailable"
                description={resource.error}
                onRetry={resource.reload}
                compact
            />
        )
    }

    const data = resource.data

    const cards = [
        {
            label: 'Available units',
            value: data?.availableQuantity,
            icon: Package,
            description: 'Available across all books',
        },
        {
            label: 'Reserved units',
            value: data?.reservedQuantity,
            icon: Layers,
            description: 'Allocated to active reservations',
        },
        {
            label: 'Low-stock books',
            value: data?.lowStockBooks,
            icon: AlertTriangle,
            description: 'Published books below the stock threshold',
        },
        {
            label: 'Out-of-stock books',
            value: data?.outOfStockBooks,
            icon: BookOpen,
            description: 'Published books without available units',
        },
    ]

    return (
        <section aria-label="Inventory overview">
            <div className="inventory-overview-grid">
                {cards.map((card) => (
                    <StatCard
                        key={card.label}
                        label={card.label}
                        value={formatQuantity(card.value)}
                        icon={card.icon}
                        description={card.description}
                        loading={resource.loading}
                        unavailable={
                            !resource.loading &&
                            card.value == null
                        }
                    />
                ))}
            </div>

            {data && (
                <div className="inventory-overview-summary">
                    <span>
                        Total books:
                        <strong>
                            {formatQuantity(data.totalBooks)}
                        </strong>
                    </span>

                    <span>
                        Total tracked units:
                        <strong>
                            {formatQuantity(data.totalTrackedQuantity)}
                        </strong>
                    </span>

                    <span>
                        Published books with stock:
                        <strong>
                            {formatQuantity(data.inStockBooks)}
                        </strong>
                    </span>
                </div>
            )}
        </section>
    )
}
