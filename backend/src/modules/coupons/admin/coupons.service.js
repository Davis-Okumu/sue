import { ApiError } from '../../../utils/api-error.js';

import * as repository from './coupons.repository.js';

function invalid(message, code) {
    return new ApiError(422, message, { code });
}

function conflict(message, code) {
    return new ApiError(409, message, { code });
}

function validateCoupon(data) {
    if (Number(data.discountValue) <= 0) {
        throw invalid(
            'The discount must be greater than zero.',
            'ADMIN_COUPON_DISCOUNT_INVALID',
        );
    }

    if (
        data.discountType === 'percentage'
        && Number(data.discountValue) > 100
    ) {
        throw invalid(
            'Percentage discounts cannot exceed 100%.',
            'ADMIN_COUPON_PERCENTAGE_INVALID',
        );
    }

    if (
        data.startsAt
        && data.expiresAt
        && data.expiresAt <= data.startsAt
    ) {
        throw invalid(
            'The expiration date must follow the start date.',
            'ADMIN_COUPON_DATES_INVALID',
        );
    }

    if (
        data.usageLimit !== null
        && data.usageLimit < (data.usedCount ?? 0)
    ) {
        throw conflict(
            'The usage limit cannot be below recorded usage.',
            'ADMIN_COUPON_USAGE_LIMIT_INVALID',
        );
    }
}

function validateActivation(data) {
    if (!data.isActive) {
        return;
    }

    const now = new Date()
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');

    if (data.expiresAt && data.expiresAt <= now) {
        throw conflict(
            'An expired coupon cannot be activated.',
            'ADMIN_COUPON_EXPIRED',
        );
    }

    if (
        data.usageLimit !== null
        && (data.usedCount ?? 0) >= data.usageLimit
    ) {
        throw conflict(
            'An exhausted coupon cannot be activated.',
            'ADMIN_COUPON_EXHAUSTED',
        );
    }
}

function validateUpdate(current, changes, references) {
    const proposed = {
        ...current,
        ...changes,
    };

    const historicalFields = [
        'code',
        'discountType',
        'discountValue',
        'minimumOrderAmount',
    ];

    const previouslyUsed = (
        current.usedCount > 0
        || references.hasOrders
    );

    if (previouslyUsed) {
        for (const field of historicalFields) {
            if (
                Object.hasOwn(changes, field)
                && changes[field] !== current[field]
            ) {
                throw conflict(
                    'Create a new coupon to change previously used discount terms.',
                    'ADMIN_COUPON_HISTORY_PROTECTED',
                );
            }
        }
    }

    if (
        references.hasCarts
        && Object.hasOwn(changes, 'code')
        && changes.code !== current.code
    ) {
        throw conflict(
            'The coupon code is referenced by existing carts.',
            'ADMIN_COUPON_CART_REFERENCE',
        );
    }

    validateCoupon(proposed);

    if (changes.isActive === true) {
        validateActivation(proposed);
    }
}

export async function getOverview() {
    return repository.getCouponOverview();
}

export async function getCoupons(query) {
    return repository.listCoupons(query);
}

export async function getCoupon(id) {
    const coupon = await repository.findCouponById(id);

    if (!coupon) {
        throw new ApiError(
            404,
            'Coupon not found.',
            { code: 'ADMIN_COUPON_NOT_FOUND' },
        );
    }

    return coupon;
}

export async function createCoupon(data) {
    validateCoupon(data);
    validateActivation(data);

    return repository.insertCoupon(data);
}

export async function editCoupon(id, changes) {
    return repository.updateCoupon(
        id,
        changes,
        validateUpdate,
    );
}

export async function changeCouponStatus(id, data) {
    return repository.updateCoupon(
        id,
        { isActive: data.isActive },
        validateUpdate,
    );
}

export async function removeCoupon(id) {
    return repository.deleteCoupon(id);
}

export async function getCouponOrders(id, query) {
    return repository.listCouponOrders(id, query);
}
