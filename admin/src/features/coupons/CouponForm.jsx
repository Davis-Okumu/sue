import { useState } from 'react'
import Button from '../../components/common/Button.jsx'
import { couponsApi } from './coupons.api.js'
import {
    initialCoupon,
    validateCoupon,
    couponPayload,
    couponChanges,
} from './coupons.validation.js'
import { useCouponMutation } from './useCoupons.js'
import { errorMessage } from './coupons.utils.js'
import './CouponForm.css'

export default function CouponForm({
    coupon = null,
    onSaved,
    onClose,
}) {
    const [values, setValues] = useState(() => initialCoupon(coupon))
    const [errors, setErrors] = useState({})
    const [error, setError] = useState('')

    const mutation = useCouponMutation()
    const editing = Boolean(coupon)
    const historical = (coupon?.usedCount ?? 0) > 0

    function change(key, value) {
        setValues((current) => ({
            ...current,
            [key]: value,
        }))

        setErrors((current) => ({
            ...current,
            [key]: undefined,
        }))
    }

    async function submit(event) {
        event.preventDefault()
        setError('')

        const validation = validateCoupon(values, coupon)
        setErrors(validation)

        if (Object.keys(validation).length) return

        try {
            const body = editing
                ? couponChanges(values, coupon)
                : couponPayload(values)

            if (editing && Object.keys(body).length === 0) {
                onClose()
                return
            }

            const saved = await mutation.execute(() =>
                editing
                    ? couponsApi.update(coupon.id, body)
                    : couponsApi.create(body),
            )

            onSaved(saved)
        } catch (requestError) {
            setError(errorMessage(requestError))
        }
    }

    function field(key, label, options = {}) {
        return (
            <label className="coupon-form-field">
                <span>{label}</span>

                <input
                    {...options}
                    value={values[key]}
                    aria-invalid={Boolean(errors[key])}
                    onChange={(event) => change(key, event.target.value)}
                />

                {errors[key] && (
                    <small role="alert">{errors[key]}</small>
                )}
            </label>
        )
    }

    return (
        <section className="coupon-panel">
            <div className="coupon-panel-heading">
                <div>
                    <h2>{editing ? 'Edit coupon' : 'Create coupon'}</h2>
                    <p>Configure promotional discount rules and availability.</p>
                </div>
            </div>

            {historical && (
                <p className="coupon-notice">
                    Previously redeemed coupons have protected discount terms.
                </p>
            )}

            {error && (
                <div className="coupon-error" role="alert">{error}</div>
            )}

            <form className="coupon-form" onSubmit={submit}>
                <fieldset disabled={mutation.busy}>
                    <div className="coupon-form-grid">
                        {field('code', 'Coupon code', {
                            required: true,
                            disabled: historical,
                            placeholder: 'WELCOME10',
                        })}

                        <label className="coupon-form-field">
                            <span>Discount type</span>

                            <select
                                value={values.discountType}
                                disabled={historical}
                                onChange={(event) =>
                                    change('discountType', event.target.value)
                                }
                            >
                                <option value="percentage">Percentage</option>
                                <option value="fixed">Fixed amount (KES)</option>
                            </select>

                            {errors.discountType && (
                                <small>{errors.discountType}</small>
                            )}
                        </label>

                        {field('discountValue', 'Discount value', {
                            required: true,
                            inputMode: 'decimal',
                            disabled: historical,
                        })}

                        {field('minimumOrderAmount', 'Minimum order (KES)', {
                            required: true,
                            inputMode: 'decimal',
                            disabled: historical,
                        })}

                        {field('usageLimit', 'Usage limit', {
                            type: 'number',
                            min: 1,
                            step: 1,
                            placeholder: 'Unlimited',
                        })}

                        {field('startsAt', 'Start date and time (UTC)', {
                            type: 'datetime-local',
                            step: 1,
                        })}

                        {field('expiresAt', 'Expiration date and time (UTC)', {
                            type: 'datetime-local',
                            step: 1,
                        })}

                        <label className="coupon-form-field coupon-full-width">
                            <span>Description</span>

                            <textarea
                                rows={4}
                                value={values.description}
                                onChange={(event) =>
                                    change('description', event.target.value)
                                }
                            />
                        </label>

                        <label className="coupon-checkbox">
                            <input
                                type="checkbox"
                                checked={values.isActive}
                                onChange={(event) =>
                                    change('isActive', event.target.checked)
                                }
                            />
                            Enable coupon
                        </label>
                    </div>
                </fieldset>

                <div className="coupon-form-actions">
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={mutation.busy}
                        onClick={onClose}
                    >
                        Cancel
                    </Button>

                    <Button
                        type="submit"
                        loading={mutation.busy}
                    >
                        {editing ? 'Save changes' : 'Create coupon'}
                    </Button>
                </div>
            </form>
        </section>
    )
}