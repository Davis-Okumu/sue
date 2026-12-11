import { useState } from 'react'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'

import {
    count,
    registrationIssue,
} from './programs.utils.js'

import './ProgramRegistrationControl.css'

export default function ProgramRegistrationControl({
    program,
    busy,
    disabled,
    onRegistrationChange,
    onFeaturedChange,
}) {
    const [pending, setPending] = useState(null)

    const enabled = program.registrationEnabled === true
    const effective = program.registrationOpen === true

    const issue = registrationIssue(program)

    const canFeature = (
        program.isFeatured === true ||
        ['published', 'coming_soon'].includes(program.status)
    )

    async function confirm() {
        if (disabled || busy || !pending) return

        if (pending.type === 'registration') {
            if (pending.value && issue) return

            await onRegistrationChange(pending.value)
        } else {
            if (pending.value && !canFeature) return

            await onFeaturedChange(pending.value)
        }

        setPending(null)
    }

    return (
        <div className="program-registration-controls">
            <section className="program-registration-card">
                <h3>Registration availability</h3>

                <dl>
                    <div>
                        <dt>Administrator setting</dt>
                        <dd>{enabled ? 'Enabled' : 'Disabled'}</dd>
                    </div>

                    <div>
                        <dt>Effective availability</dt>
                        <dd>
                            <StatusBadge
                                status={effective ? 'active' : 'inactive'}
                                label={effective ? 'Open' : 'Closed'}
                            />
                        </dd>
                    </div>

                    <div>
                        <dt>Capacity</dt>
                        <dd>
                            {program.capacity === null
                                ? 'Unlimited'
                                : count(program.capacity)}
                        </dd>
                    </div>

                    <div>
                        <dt>Occupied places</dt>
                        <dd>{count(program.occupiedSlots)}</dd>
                    </div>

                    <div>
                        <dt>Remaining places</dt>
                        <dd>
                            {program.capacity === null
                                ? 'Unlimited'
                                : count(program.remainingSlots)}
                        </dd>
                    </div>
                </dl>

                {issue && (
                    <p className="program-registration-note">{issue}</p>
                )}

                <Button
                    variant={enabled ? 'outline' : 'primary'}
                    disabled={
                        disabled ||
                        busy ||
                        Boolean(pending) ||
                        (!enabled && Boolean(issue))
                    }
                    onClick={() => setPending({
                        type: 'registration',
                        value: !enabled,
                        label: enabled
                            ? 'Close registrations'
                            : 'Open registrations',
                    })}
                >
                    {enabled ? 'Close registrations' : 'Open registrations'}
                </Button>
            </section>

            <section className="program-registration-card">
                <h3>Featured placement</h3>

                <p>
                    {program.isFeatured
                        ? 'This program is marked as featured.'
                        : 'This program is not currently featured.'}
                </p>

                {!canFeature && (
                    <p className="program-registration-note">
                        Only published and coming-soon programs can be featured.
                    </p>
                )}

                <Button
                    variant="outline"
                    disabled={
                        disabled ||
                        busy ||
                        !canFeature ||
                        Boolean(pending)
                    }
                    onClick={() => setPending({
                        type: 'featured',
                        value: !program.isFeatured,
                        label: program.isFeatured
                            ? 'Remove featured placement'
                            : 'Feature program',
                    })}
                >
                    {program.isFeatured
                        ? 'Remove featured placement'
                        : 'Feature program'}
                </Button>
            </section>

            {pending && (
                <section
                    className="program-registration-confirmation"
                    aria-label="Confirm program change"
                >
                    <strong>{pending.label}?</strong>

                    <p>
                        This changes the program configuration.
                        Existing participant records are not directly modified.
                    </p>

                    <div className="program-registration-actions">
                        <Button
                            loading={busy}
                            disabled={disabled}
                            onClick={confirm}
                        >
                            Confirm change
                        </Button>

                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setPending(null)}
                        >
                            Cancel
                        </Button>
                    </div>
                </section>
            )}
        </div>
    )
}
