import { useState } from 'react'

import Button from '../../components/common/Button.jsx'

import programsApi from './programs.api.js'

import {
    DELIVERY_FORMATS,
    PROTECTED_FIELDS,
    TEXT_FIELDS,
    validateProgramForm,
} from './programs.validation.js'

import {
    activeRegistrations,
    buildUpdatePayload,
    createForm,
    errorMessage,
    isEditable,
    label,
    publicationIssue,
} from './programs.utils.js'

import { useProgramMutation } from './usePrograms.js'

import './ProgramForm.css'

export default function ProgramForm({
    program,
    onCancel,
    onSaved,
    onUncertain,
}) {
    const editing = Boolean(program)

    const [form, setForm] = useState(() => createForm(program))
    const [errors, setErrors] = useState({})
    const [notice, setNotice] = useState('')

    const mutation = useProgramMutation(onSaved, onUncertain)

    const locked = editing && activeRegistrations(program) !== 0
    const disabled = mutation.busy || mutation.uncertain

    function change(field, value) {
        setForm(previous => ({
            ...previous,
            [field]: value,
        }))

        setErrors(previous => ({
            ...previous,
            [field]: undefined,
        }))

        setNotice('')
    }

    function fieldDisabled(field) {
        return disabled || (
            locked && PROTECTED_FIELDS.includes(field)
        )
    }

    async function submit(event) {
        event.preventDefault()

        if (disabled) return

        const validation = validateProgramForm(form)

        setErrors(validation.errors)

        if (!validation.valid) return

        if (editing && !form.slug.trim()) {
            setErrors({ slug: 'An existing slug cannot be cleared.' })
            return
        }

        const payload = editing
            ? buildUpdatePayload(program, form, validation.payload)
            : validation.payload

        if (editing && Object.keys(payload).length === 0) {
            setNotice('No changes to save.')
            return
        }

        if (
            editing &&
            payload.capacity != null &&
            payload.capacity < program.occupiedSlots
        ) {
            setErrors({
                capacity: 'Capacity cannot be lower than occupied places.',
            })

            return
        }

        if (editing && program.status === 'published') {
            const issue = publicationIssue({
                ...program,
                ...payload,
            })

            if (issue) {
                setNotice(issue)
                return
            }
        }

        await mutation.execute(() => editing
            ? programsApi.update(program.id, payload)
            : programsApi.create(payload)
        )
    }

    function field(name, title, options = {}) {
        const {
            type = 'text',
            multiline = false,
            rows = 4,
            hint,
            required = false,
            step,
            min,
        } = options

        const props = {
            id: `program-field-${name}`,
            value: form[name] ?? '',
            disabled: fieldDisabled(name),
            required,
            maxLength: TEXT_FIELDS[name],
            'aria-invalid': Boolean(errors[name]),
            'aria-describedby': errors[name]
                ? `program-error-${name}`
                : undefined,
            onChange: event => change(name, event.target.value),
        }

        return (
            <div className={`program-form-field ${multiline ? 'wide' : ''}`}>
                <label htmlFor={props.id}>
                    {title}{required ? ' *' : ''}
                </label>

                {multiline ? (
                    <textarea {...props} rows={rows} />
                ) : (
                    <input
                        {...props}
                        type={type}
                        step={step}
                        min={min}
                    />
                )}

                {hint && <small>{hint}</small>}

                {errors[name] && (
                    <span
                        id={`program-error-${name}`}
                        className="program-form-error"
                    >
                        {errors[name]}
                    </span>
                )}
            </div>
        )
    }

    if (editing && !isEditable(program)) {
        return (
            <section className="program-form">
                <p>This program is not editable in its current status.</p>
                <Button variant="outline" onClick={onCancel}>
                    Return to details
                </Button>
            </section>
        )
    }

    return (
        <form
            className="program-form"
            onSubmit={submit}
            noValidate
        >
            <header className="program-form-header">
                <h2>{editing ? 'Edit program' : 'Create program'}</h2>

                <p>
                    {editing
                        ? 'Update program information and configuration.'
                        : 'New programs are saved as drafts.'}
                </p>
            </header>

            {locked && (
                <div className="program-form-notice" role="status">
                    Active or unverified registration counts restrict changes
                    to pricing, schedule, delivery format and location.
                </div>
            )}

            <fieldset disabled={disabled}>
                <legend>General information</legend>

                <div className="program-form-grid">
                    {field('title', 'Program title', { required: true })}

                    {field('slug', 'URL slug', {
                        hint: editing
                            ? 'Changing the slug changes the program URL.'
                            : 'Leave blank to generate from the title.',
                    })}

                    {field('category', 'Category')}
                    {field('facilitator', 'Facilitator')}

                    {field('shortDescription', 'Short description', {
                        multiline: true,
                        rows: 3,
                    })}

                    {field('description', 'Full description', {
                        multiline: true,
                        rows: 8,
                    })}

                    {field('imageUrl', 'Program image URL', {
                        hint: 'HTTP(S) or root-relative URL.',
                    })}
                </div>
            </fieldset>

            <fieldset disabled={disabled}>
                <legend>Delivery and scheduling</legend>

                <div className="program-form-grid">
                    <div className="program-form-field">
                        <label htmlFor="program-delivery-format">
                            Delivery format
                        </label>

                        <select
                            id="program-delivery-format"
                            value={form.deliveryFormat}
                            disabled={fieldDisabled('deliveryFormat')}
                            onChange={event => change(
                                'deliveryFormat',
                                event.target.value
                            )}
                        >
                            {DELIVERY_FORMATS.map(value => (
                                <option key={value} value={value}>
                                    {label(value)}
                                </option>
                            ))}
                        </select>

                        {errors.deliveryFormat && (
                            <span className="program-form-error">
                                {errors.deliveryFormat}
                            </span>
                        )}
                    </div>

                    {field('location', 'Location')}

                    {field('durationMinutes', 'Duration in minutes', {
                        type: 'number',
                        min: 1,
                        step: 1,
                    })}

                    {field('startAt', 'Start date and time (EAT)', {
                        type: 'datetime-local',
                        step: 1,
                    })}

                    {field('endAt', 'End date and time (EAT)', {
                        type: 'datetime-local',
                        step: 1,
                    })}
                </div>
            </fieldset>

            <fieldset disabled={disabled}>
                <legend>Pricing and capacity</legend>

                <div className="program-form-grid">
                    {field('price', 'Registration fee (KES)', {
                        required: true,
                        hint: 'Use 0.00 for a free program.',
                    })}

                    {field('capacity', 'Participant capacity', {
                        type: 'number',
                        min: 1,
                        step: 1,
                        hint: 'Leave blank for unlimited capacity.',
                    })}
                </div>
            </fieldset>

            <fieldset disabled={disabled}>
                <legend>Benefits and curriculum</legend>

                <p className="program-form-help">
                    Enter a JSON array of text entries or objects with
                    title, description and optional duration.
                    A maximum of 50 entries is supported per section.
                </p>

                <div className="program-form-grid">
                    {field('benefits', 'Program benefits', {
                        multiline: true,
                        rows: 6,
                        hint: 'Example: ["Stress management skills"]',
                    })}

                    {field('curriculum', 'Program curriculum', {
                        multiline: true,
                        rows: 8,
                        hint: 'Example: [{"title":"Introduction","duration":"30 minutes"}]',
                    })}
                </div>
            </fieldset>

            {Object.values(errors).some(Boolean) && (
                <p className="program-form-error" role="alert">
                    Correct the highlighted fields before saving.
                </p>
            )}

            {notice && (
                <div className="program-form-notice" role="status">
                    {notice}
                </div>
            )}

            {mutation.error && (
                <div className="program-form-error" role="alert">
                    {errorMessage(mutation.error)}
                </div>
            )}

            {mutation.uncertain && (
                <div className="program-form-notice" role="alert">
                    The save outcome could not be confirmed.
                    Return to the directory and verify the saved record
                    before attempting another change.
                </div>
            )}

            <footer className="program-form-actions">
                <Button
                    type="submit"
                    loading={mutation.busy}
                    disabled={disabled}
                >
                    {editing ? 'Save changes' : 'Create draft'}
                </Button>

                <Button
                    variant="outline"
                    onClick={onCancel}
                    disabled={mutation.busy}
                >
                    {mutation.uncertain ? 'Return and refresh' : 'Cancel'}
                </Button>
            </footer>
        </form>
    )
}
