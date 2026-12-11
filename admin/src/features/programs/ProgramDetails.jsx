import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'

import programsApi from './programs.api.js'

import ProgramStatusForm from './ProgramStatusForm.jsx'
import ProgramRegistrationControl from './ProgramRegistrationControl.jsx'

import { validateImageUrl } from './programs.validation.js'
import { useProgramMutation } from './usePrograms.js'

import {
    count,
    errorMessage,
    formatDate,
    isEditable,
    label,
    money,
} from './programs.utils.js'

import './ProgramDetails.css'

function DetailFields({ fields }) {
    return (
        <dl className="program-detail-fields">
            {fields.map(([title, value]) => (
                <div key={title}>
                    <dt>{title}</dt>
                    <dd>{value ?? 'Not specified'}</dd>
                </div>
            ))}
        </dl>
    )
}

function ContentEntries({ title, entries }) {
    return (
        <section className="program-detail-card">
            <h3>{title}</h3>

            {!Array.isArray(entries) || entries.length === 0 ? (
                <p className="program-detail-muted">
                    No entries provided.
                </p>
            ) : (
                <ol className="program-content-entries">
                    {entries.map((entry, index) => (
                        <li key={index}>
                            {typeof entry === 'string' ? (
                                <p>{entry}</p>
                            ) : (
                                <>
                                    <strong>{entry?.title}</strong>
                                    {entry?.description && (
                                        <p>{entry.description}</p>
                                    )}
                                    {entry?.duration && (
                                        <small>{entry.duration}</small>
                                    )}
                                </>
                            )}
                        </li>
                    ))}
                </ol>
            )}
        </section>
    )
}

export default function ProgramDetails({
    program,
    onBack,
    onEdit,
    onChanged,
    onUncertain,
    onRefresh,
}) {
    const mutation = useProgramMutation(onChanged, onUncertain)

    const disabled = mutation.busy || mutation.uncertain

    const image = program.imageUrl &&
        validateImageUrl(program.imageUrl)
        ? program.imageUrl
        : null

    return (
        <article className="program-details">
            <header className="program-detail-header">
                <div>
                    <div className="program-detail-heading">
                        <h2>{program.title}</h2>
                        <StatusBadge status={program.status} />
                    </div>

                    <p>Program #{program.id}</p>
                </div>

                <div className="program-detail-actions">
                    <Button
                        variant="outline"
                        onClick={onBack}
                        disabled={mutation.busy}
                    >
                        Back to programs
                    </Button>

                    <Button
                        variant="outline"
                        onClick={onRefresh}
                        disabled={mutation.busy}
                    >
                        Refresh
                    </Button>

                    {isEditable(program) && (
                        <Button
                            onClick={onEdit}
                            disabled={disabled}
                        >
                            Edit program
                        </Button>
                    )}
                </div>
            </header>

            {mutation.error && (
                <div className="program-detail-error" role="alert">
                    {errorMessage(mutation.error)}
                </div>
            )}

            {mutation.uncertain && (
                <div className="program-detail-notice" role="alert">
                    The change could not be confirmed.
                    Refresh the program before attempting another operation.
                </div>
            )}

            <div className="program-detail-layout">
                <div className="program-detail-main">
                    <section className="program-detail-card">
                        <h3>Program information</h3>

                        {image && (
                            <img
                                className="program-detail-image"
                                src={image}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={event => {
                                    event.currentTarget.hidden = true
                                }}
                            />
                        )}

                        <DetailFields fields={[
                            ['Title', program.title],
                            ['Slug', program.slug],
                            ['Category', program.category || 'Not specified'],
                            ['Facilitator', program.facilitator],
                            ['Created', formatDate(program.createdAt)],
                            ['Last updated', formatDate(program.updatedAt)],
                        ]} />

                        <h4>Short description</h4>
                        <p className="program-detail-description">
                            {program.shortDescription || 'No short description.'}
                        </p>

                        <h4>Full description</h4>
                        <p className="program-detail-description">
                            {program.description || 'No description.'}
                        </p>
                    </section>

                    <section className="program-detail-card">
                        <h3>Delivery and schedule</h3>

                        <DetailFields fields={[
                            ['Delivery format', label(program.deliveryFormat)],
                            ['Location', program.location],
                            ['Duration', program.durationMinutes == null
                                ? 'Not specified'
                                : `${program.durationMinutes} minutes`],
                            ['Starts (EAT)', formatDate(program.startAt)],
                            ['Ends (EAT)', formatDate(program.endAt)],
                            ['Registration fee', money(
                                program.priceDecimal,
                                program.currency
                            )],
                        ]} />
                    </section>

                    <section className="program-detail-card">
                        <h3>Registration statistics</h3>

                        <DetailFields fields={[
                            ['Total registrations', count(program.registrations?.total)],
                            ['Pending', count(program.registrations?.pending)],
                            ['Confirmed', count(program.registrations?.confirmed)],
                            ['Completed', count(program.registrations?.completed)],
                            ['Cancelled', count(program.registrations?.cancelled)],
                            ['Occupied places', count(program.occupiedSlots)],
                        ]} />

                        <p className="program-detail-muted">
                            Pending, confirmed and completed registrations
                            count towards occupied places.
                        </p>
                    </section>

                    <ContentEntries
                        title="Program benefits"
                        entries={program.benefits}
                    />

                    <ContentEntries
                        title="Program curriculum"
                        entries={program.curriculum}
                    />
                </div>

                <aside className="program-detail-sidebar">
                    <ProgramStatusForm
                        program={program}
                        busy={mutation.busy}
                        disabled={disabled}
                        onChange={status => mutation.execute(
                            () => programsApi.changeStatus(program.id, status)
                        )}
                    />

                    <ProgramRegistrationControl
                        program={program}
                        busy={mutation.busy}
                        disabled={disabled}
                        onRegistrationChange={value => mutation.execute(
                            () => programsApi.changeRegistration(
                                program.id,
                                value
                            )
                        )}
                        onFeaturedChange={value => mutation.execute(
                            () => programsApi.changeFeatured(
                                program.id,
                                value
                            )
                        )}
                    />
                </aside>
            </div>
        </article>
    )
}
