import { appConfig } from '../config/env.js';

const MAX_AMOUNT = 9999999999.99;
const MAX_MINOR_UNITS = 999999999999;

export function isValidAmount(value) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return false;
    }

    if (
        typeof value === 'string' &&
        !/^[0-9]+(?:\.[0-9]{1,2})?$/u.test(
            value.trim(),
        )
    ) {
        return false;
    }

    const amount = Number(value);

    if (
        !Number.isFinite(amount) ||
        amount < 0 ||
        amount > MAX_AMOUNT
    ) {
        return false;
    }

    return (
        Math.abs(
            amount * 100 - Math.round(amount * 100),
        ) < 0.0002
    );
}

export function toMinorUnits(value) {
    if (!isValidAmount(value)) {
        throw new TypeError('Invalid monetary amount.');
    }

    return Math.round(Number(value) * 100);
}

export function fromMinorUnits(value) {
    if (
        !Number.isSafeInteger(value) ||
        value < 0 ||
        value > MAX_MINOR_UNITS
    ) {
        throw new RangeError(
            'Invalid monetary minor units.',
        );
    }

    return value / 100;
}

export function normalizeAmount(value) {
    return fromMinorUnits(
        toMinorUnits(value),
    );
}

export function formatCurrency(
    value,
    currency = appConfig.currency,
) {
    return new Intl.NumberFormat(
        appConfig.locale,
        {
            style: 'currency',
            currency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        },
    ).format(normalizeAmount(value));
}

export function calculateSubtotal(
    price,
    quantity,
) {
    if (
        !Number.isSafeInteger(quantity) ||
        quantity < 1
    ) {
        throw new TypeError('Invalid quantity.');
    }

    return fromMinorUnits(
        toMinorUnits(price) * quantity,
    );
}

export function calculatePercentageDiscount(
    amount,
    percentage,
) {
    if (
        !isValidAmount(percentage) ||
        Number(percentage) > 100
    ) {
        throw new RangeError(
            'Discount percentage must be between 0 and 100.',
        );
    }

    const amountMinor = toMinorUnits(amount);
    const percentageBasisPoints =
        toMinorUnits(percentage);

    const discountMinor = Number(
        (
            BigInt(amountMinor) *
            BigInt(percentageBasisPoints) +
            5000n
        ) / 10000n,
    );

    return fromMinorUnits(discountMinor);
}

export function calculateTotal({
    subtotal = 0,
    discount = 0,
    delivery = 0,
} = {}) {
    const subtotalMinor = toMinorUnits(subtotal);

    const discountMinor = Math.min(
        subtotalMinor,
        toMinorUnits(discount),
    );

    const deliveryMinor = toMinorUnits(delivery);

    return fromMinorUnits(
        subtotalMinor -
        discountMinor +
        deliveryMinor,
    );
}

export function sumAmounts(amounts = []) {
    const total = amounts.reduce(
        (sum, amount) => sum + toMinorUnits(amount),
        0,
    );

    return fromMinorUnits(total);
}
