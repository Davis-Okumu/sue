import {
    DATE_FIELDS,
    VERSION_FIELDS,
} from './audiences.validation.js';

import './SegmentRuleBuilder.css';

const LABELS = {
    subscribedAt: 'Subscription date',
    createdAt: 'Subscriber creation date',
    consentAcceptedAt: 'Consent acceptance date',
    consentVersion: 'Consent version',
    privacyPolicyVersion: 'Privacy policy version',
};

export default function SegmentRuleBuilder({
    rules,
    onChange,
    disabled = false,
}) {
    const conditions = rules.conditions;

    function update(index, next) {
        onChange({
            ...rules,
            conditions: conditions.map((condition, position) =>
                position === index ? next : condition,
            ),
        });
    }

    return (
        <section className="segment-rule-builder">
            <h3>Dynamic audience rules</h3>

            <label>
                Matching mode
                <select
                    disabled={disabled}
                    value={rules.match}
                    onChange={event => onChange({
                        ...rules,
                        match: event.target.value,
                    })}
                >
                    <option value="all">All conditions</option>
                    <option value="any">Any condition</option>
                </select>
            </label>

            {conditions.map((condition, index) => {
                const dateField = DATE_FIELDS.includes(condition.field);

                return (
                    <article key={index}>
                        <strong>Condition {index + 1}</strong>

                        <label>
                            Field
                            <select
                                disabled={disabled}
                                value={condition.field}
                                onChange={event => {
                                    const field = event.target.value;

                                    update(index, {
                                        field,
                                        operator: DATE_FIELDS.includes(field)
                                            ? 'onOrAfter'
                                            : 'equals',
                                        value: '',
                                    });
                                }}
                            >
                                {[...DATE_FIELDS, ...VERSION_FIELDS]
                                    .map(field => (
                                        <option key={field} value={field}>
                                            {LABELS[field]}
                                        </option>
                                    ))}
                            </select>
                        </label>

                        <label>
                            Operator
                            <select
                                disabled={disabled}
                                value={condition.operator}
                                onChange={event => update(index, {
                                    ...condition,
                                    operator: event.target.value,
                                    value: '',
                                })}
                            >
                                {dateField ? (
                                    <>
                                        <option value="onOrAfter">
                                            On or after
                                        </option>
                                        <option value="before">Before</option>
                                    </>
                                ) : (
                                    <>
                                        <option value="equals">Equals</option>
                                        <option value="in">In list</option>
                                    </>
                                )}
                            </select>
                        </label>

                        <label>
                            {dateField
                                ? 'Date and time (UTC)'
                                : condition.operator === 'in'
                                    ? 'Comma-separated versions'
                                    : 'Version identifier'}

                            <input
                                disabled={disabled}
                                value={Array.isArray(condition.value)
                                    ? condition.value.join(', ')
                                    : condition.value}
                                placeholder={dateField
                                    ? '2026-11-01T00:00:00Z'
                                    : 'Version'}
                                onChange={event => update(index, {
                                    ...condition,
                                    value: event.target.value,
                                })}
                            />
                        </label>

                        <button
                            type="button"
                            disabled={disabled}
                            onClick={() => onChange({
                                ...rules,
                                conditions: conditions.filter(
                                    (_, position) => position !== index,
                                ),
                            })}
                        >
                            Remove condition
                        </button>
                    </article>
                );
            })}

            <button
                type="button"
                disabled={disabled || conditions.length >= 20}
                onClick={() => onChange({
                    ...rules,
                    conditions: [
                        ...conditions,
                        {
                            field: 'subscribedAt',
                            operator: 'onOrAfter',
                            value: '',
                        },
                    ],
                })}
            >
                Add condition ({conditions.length}/20)
            </button>

            <p>
                Audience rules never establish newsletter consent.
                Delivery requires independent eligibility checks.
            </p>
        </section>
    );
}