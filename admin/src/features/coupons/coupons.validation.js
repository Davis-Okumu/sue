import { utcInput, utcTimestamp } from './coupons.utils.js'

export function initialCoupon(coupon = null) {
    return {
        code: coupon?.code ?? '',
        description: coupon?.description ?? '',
        discountType: coupon?.discountType ?? 'percentage',
        discountValue: coupon?.discountValue ?? '',
        minimumOrderAmount: coupon?.minimumOrderAmount ?? '0.00',
        usageLimit: coupon?.usageLimit ?? '',
        startsAt: utcInput(coupon?.startsAt),
        expiresAt: utcInput(coupon?.expiresAt),
        isActive: coupon?.isActive ?? false,
    }
}

export function validateCoupon(values, current = null) {
    const errors = {}

    const code = values.code.trim().toUpperCase()
    const moneyPattern = /^\d{1,10}(?:\.\d{1,2})?$/

    if (!code || !/^[A-Z0-9_-]+$/.test(code)) {
        errors.code = 'Enter a valid coupon code.'
    }

    if (!['percentage', 'fixed'].includes(values.discountType)) {
        errors.discountType = 'Select a valid discount type.'
    }

    if (
        !moneyPattern.test(String(values.discountValue)) ||
        Number(values.discountValue) <= 0
    ) {
        errors.discountValue = 'Enter a positive discount with up to two decimals.'
    }

    if (
        values.discountType === 'percentage' &&
        Number(values.discountValue) > 100
    ) {
        errors.discountValue = 'Percentage discounts cannot exceed 100%.'
    }

    if (!moneyPattern.test(String(values.minimumOrderAmount))) {
        errors.minimumOrderAmount = 'Enter a valid minimum order amount.'
    }

    if (values.usageLimit !== '') {
        const limit = Number(values.usageLimit)

        if (!Number.isSafeInteger(limit) || limit < 1) {
            errors.usageLimit = 'Enter a positive whole number.'
        } else if (limit < (current?.usedCount ?? 0)) {
            errors.usageLimit = 'The limit cannot be below recorded usage.'
        }
    }

    if (
        values.startsAt &&
        values.expiresAt &&
        values.expiresAt <= values.startsAt
    ) {
        errors.expiresAt = 'Expiration must follow the start date.'
    }

    if (
        values.isActive &&
        values.expiresAt &&
        new Date(`${values.expiresAt}Z`) <= new Date()
    ) {
        errors.expiresAt = 'An expired coupon cannot be active.'
    }

    if (
        values.isActive &&
        values.usageLimit !== '' &&
        Number(values.usageLimit) <= (current?.usedCount ?? 0)
    ) {
        errors.usageLimit = 'An exhausted coupon cannot be active.'
    }

    return errors
}

export function couponPayload(values) {
    return {
        code: values.code.trim().toUpperCase(),
        description: values.description.trim() || null,
        discountType: values.discountType,
        discountValue: Number(values.discountValue).toFixed(2),
        minimumOrderAmount: Number(values.minimumOrderAmount).toFixed(2),
        usageLimit: values.usageLimit === ''
            ? null
            : Number(values.usageLimit),
        startsAt: utcTimestamp(values.startsAt),
        expiresAt: utcTimestamp(values.expiresAt),
        isActive: Boolean(values.isActive),
    }
}

export function couponChanges(values, current) {
    const payload = couponPayload(values)
    const original = couponPayload(initialCoupon(current))

    return Object.fromEntries(
        Object.entries(payload).filter(
            ([key, value]) => value !== original[key],
        ),
    )
}