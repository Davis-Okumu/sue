import {
    ShoppingBag,
    ClipboardList,
    Package,
    Truck,
    CheckCircle,
    Clock,
} from 'lucide-react'

import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import { formatCount } from './orders.utils.js'

import './OrdersOverview.css'

export default function OrdersOverview({ resource }) {
    const { data, loading, error, refresh } = resource

    if (error) {
        return (
            <FeedbackState
                type="error"
                title="Order statistics unavailable"
                description={error}
                onRetry={refresh}
            />
        )
    }

    const cards = [
        {
            label: 'Total orders',
            value: data?.totalOrders,
            icon: ShoppingBag,
            description: 'All recorded orders',
        },
        {
            label: 'Pending payment',
            value: data?.statusCounts?.pending_payment,
            icon: Clock,
            description: 'Orders awaiting payment',
        },
        {
            label: 'Awaiting processing',
            value: data?.awaitingProcessing,
            icon: ClipboardList,
            description: 'Recorded confirmed orders',
        },
        {
            label: 'Awaiting dispatch',
            value: data?.awaitingDispatch,
            icon: Package,
            description: 'Recorded processing orders',
        },
        {
            label: 'In transit',
            value: data?.inTransit,
            icon: Truck,
            description: 'Recorded shipped orders',
        },
        {
            label: 'Completed',
            value: data?.completed,
            icon: CheckCircle,
            description: 'Recorded delivered orders',
        },
    ]

    return (
        <section
            className="orders-overview"
            aria-label="Order statistics"
        >
            {cards.map((card) => (
                <StatCard
                    key={card.label}
                    label={card.label}
                    value={formatCount(card.value)}
                    icon={card.icon}
                    description={card.description}
                    loading={loading}
                    unavailable={
                        !loading &&
                        card.value == null
                    }
                />
            ))}
        </section>
    )
}
