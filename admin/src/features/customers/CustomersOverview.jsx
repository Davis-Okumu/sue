import {
    Users,
    UserCheck,
    UserX,
    UserPlus,
    MailCheck,
    ShoppingBag,
    ClipboardList,
} from 'lucide-react'

import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from 'recharts'

import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import { formatCount } from './customers.utils.js'

import './CustomersOverview.css'

const metrics = [
    ['Total customers', 'totalCustomers', Users],
    ['Active accounts', 'activeCustomers', UserCheck],
    ['Suspended accounts', 'suspendedCustomers', UserX],
    ['Inactive accounts', 'inactiveCustomers', UserX],
    ['Verified emails', 'verifiedCustomers', MailCheck],
    ['Unverified emails', 'unverifiedCustomers', Users],
    ['New today', 'newToday', UserPlus],
    ['New this month', 'newThisMonth', UserPlus],
    ['Customers with accepted orders', 'customersWithAcceptedOrders', ShoppingBag],
    ['Customers with program registrations', 'customersWithProgramRegistrations', ClipboardList],
]

export default function CustomersOverview({ resource }) {
    const { data, loading, error, refresh } = resource

    if (error) {
        return (
            <FeedbackState
                type="error"
                title="Customer overview unavailable"
                description={error}
                onRetry={refresh}
            />
        )
    }

    const trend = Array.isArray(data?.registrationTrend)
        ? data.registrationTrend
        : null

    return (
        <section className="customers-overview">
            <div className="customers-metrics">
                {metrics.map(([label, field, Icon]) => (
                    <StatCard
                        key={field}
                        label={label}
                        icon={Icon}
                        value={formatCount(data?.[field])}
                        loading={loading}
                        unavailable={!loading && data?.[field] == null}
                    />
                ))}
            </div>

            <div className="customers-trend">
                <div className="customers-trend-heading">
                    <h2>Customer registrations</h2>
                    <p>Last 30 days · Africa/Nairobi</p>
                </div>

                {loading ? (
                    <FeedbackState type="loading" compact />
                ) : !trend ? (
                    <FeedbackState
                        type="error"
                        title="Registration trend unavailable"
                        onRetry={refresh}
                        compact
                    />
                ) : trend.length === 0 ? (
                    <FeedbackState
                        type="empty"
                        title="No registrations recorded"
                        compact
                    />
                ) : (
                    <>
                        <div className="customers-chart">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={trend}>
                                    <CartesianGrid
                                        strokeDasharray="3 3"
                                        vertical={false}
                                    />
                                    <XAxis
                                        dataKey="date"
                                        tickFormatter={(value) => String(value).slice(5, 10)}
                                        tick={{ fontSize: 11 }}
                                    />
                                    <YAxis allowDecimals={false} />
                                    <Tooltip />
                                    <Bar
                                        dataKey="count"
                                        name="Registrations"
                                        fill="#527d69"
                                        radius={[4, 4, 0, 0]}
                                    />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>

                        <p className="customers-chart-note">
                            Only dates returned by the backend are displayed.
                        </p>
                    </>
                )}
            </div>
        </section>
    )
}