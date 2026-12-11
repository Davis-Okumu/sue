import { useCallback, useState } from 'react'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'
import CouponForm from './CouponForm.jsx'
import CouponOrderHistory from './CouponOrderHistory.jsx'
import { couponsApi } from './coupons.api.js'
import { useCouponResource, useCouponMutation } from './useCoupons.js'
import {
    formatMoney,
    formatDate,
    discountLabel,
    titleCase,
    errorMessage,
} from './coupons.utils.js'
import './CouponDetails.css'

export default function CouponDetails({
    id,
    onClose,
    onChanged,
}) {
    const [editing, setEditing] = useState(false)
    const [confirmation, setConfirmation] = useState(null)

    const loader = useCallback(
        (signal) => couponsApi.get(id, signal),
        [id],
    )

    const resource = useCouponResource(loader)
    const mutation = useCouponMutation()

    function refresh() {
        resource.refresh()
        onChanged?.()
    }

    if (resource.loading) {
        return <p role="status">Loading coupon...</p>
    }

    if (resource.error) {
        return (
            <section className="coupon-panel">
                <Button variant="secondary" onClick={onClose}>
                    Back to coupons
                </Button>

                <FeedbackState
                    type="error"
                    title="Coupon unavailable"
                    description={errorMessage(resource.error)}
                    onRetry={resource.refresh}
                />
            </section>
        )
    }

    const coupon = resource.data

    if (!coupon) return null

    if (editing) {
        return (
            <CouponForm
                coupon={coupon}
                onClose={() => setEditing(false)}
                onSaved={() => {
                    setEditing(false)
                    refresh()
                }}
            />
        )
    }

    const fields = [
        ['Coupon code', coupon.code],
        ['Discount type', titleCase(coupon.discountType)],
        ['Discount value', discountLabel(coupon)],
        ['Minimum order', formatMoney(coupon.minimumOrderAmount)],
        ['Usage limit', coupon.usageLimit ?? 'Unlimited'],
        ['Recorded redemptions', coupon.usedCount],
        ['Remaining uses', coupon.remainingUses ?? 'Unlimited'],
        ['Start date (EAT)', formatDate(coupon.startsAt)],
        ['Expiration (EAT)', formatDate(coupon.expiresAt)],
        ['Created (EAT)', formatDate(coupon.createdAt)],
        ['Updated (EAT)', formatDate(coupon.updatedAt)],
    ]

    const canDelete = !coupon.isActive && coupon.usedCount === 0

    async function confirmAction() {
        if (confirmation === 'delete') {
            await mutation.execute(() => couponsApi.remove(id))
            onChanged?.()
            onClose()
            return
        }

        await mutation.execute(() =>
            couponsApi.status(id, !coupon.isActive),
        )

        refresh()
    }

    return (
        <div className="coupon-details">
            <section className="coupon-panel">
                <div className="coupon-panel-heading">
                    <div>
                        <h2>{coupon.code}</h2>
                        <p>{coupon.description || 'No description provided.'}</p>
                    </div>

                    <StatusBadge
                        status={coupon.effectiveStatus}
                        label={titleCase(coupon.effectiveStatus)}
                    />
                </div>

                <div className="coupon-detail-actions">
                    <Button variant="secondary" onClick={onClose}>
                        Back
                    </Button>

                    <Button
                        disabled={mutation.busy}
                        onClick={() => setEditing(true)}
                    >
                        Edit coupon
                    </Button>

                    <Button
                        variant="secondary"
                        disabled={mutation.busy}
                        onClick={() => setConfirmation('status')}
                    >
                        {coupon.isActive ? 'Deactivate' : 'Activate'}
                    </Button>

                    <Button
                        variant="danger"
                        disabled={!canDelete || mutation.busy}
                        onClick={() => setConfirmation('delete')}
                    >
                        Delete
                    </Button>
                </div>

                {!canDelete && (
                    <p className="coupon-notice">
                        Active or previously redeemed coupons cannot be deleted.
                    </p>
                )}

                <dl className="coupon-detail-grid">
                    {fields.map(([label, value]) => (
                        <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value ?? '—'}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <CouponOrderHistory couponId={id} />

            <ConfirmDialog
                open={Boolean(confirmation)}
                title={
                    confirmation === 'delete'
                        ? 'Delete coupon?'
                        : coupon.isActive
                            ? 'Deactivate coupon?'
                            : 'Activate coupon?'
                }
                description={
                    confirmation === 'delete'
                        ? 'This permanently removes the coupon if it has no existing references.'
                        : 'This changes the availability of the promotional coupon.'
                }
                confirmLabel={
                    confirmation === 'delete'
                        ? 'Delete coupon'
                        : coupon.isActive
                            ? 'Deactivate'
                            : 'Activate'
                }
                danger={confirmation === 'delete'}
                busy={mutation.busy}
                onConfirm={confirmAction}
                onClose={() => setConfirmation(null)}
            />
        </div>
    )
}