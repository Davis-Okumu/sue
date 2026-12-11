import { useState } from 'react'

import Button from '../../components/common/Button.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'

import {
    SETTINGS_FIELDS,
    SETTINGS_LABELS,
} from './settings.constants.js'

import {
    buildSettingsPayload,
    formatSettingsDate,
} from './settings.validation.js'

import settingsApi from './settings.api.js'
import { useSettingsMutation } from './useSettings.js'

import './SettingsEditor.css'

function Field({ field, value, onChange, disabled }) {
    const id = `setting-${field.key}`

    const props = {
        id,
        value: value ?? '',
        disabled,
        required: field.required,
        maxLength: field.maxLength,
        placeholder: field.placeholder,
        onChange: (event) => onChange(event.target.value),
    }

    return (
        <div className="settings-field">
            <label htmlFor={id}>{field.label}</label>

            {field.type === 'textarea' ? (
                <textarea {...props} rows={4} />
            ) : field.type === 'select' ? (
                <select {...props}>
                    {field.options.map(([key, label]) => (
                        <option key={key} value={key}>
                            {label}
                        </option>
                    ))}
                </select>
            ) : field.type === 'color' ? (
                <div className="settings-color-field">
                    <input {...props} type="color" />

                    <code>{value}</code>
                </div>
            ) : (
                <input
                    {...props}
                    type={field.type || 'text'}
                />
            )}

            {field.description && (
                <small>{field.description}</small>
            )}
        </div>
    )
}

export default function SettingsEditor({
    record,
    capabilities,
    onSaved,
    onReload,
    onDirtyChange,
    onBusyChange,
}) {
    const [values, setValues] = useState(
        () => ({ ...record.values }),
    )

    const [reason, setReason] = useState('')
    const [validationError, setValidationError] = useState('')
    const [confirm, setConfirm] = useState(false)
    const [notice, setNotice] = useState('')

    const mutation = useSettingsMutation()

    const section = record.section

    const canEdit =
        capabilities.configurationEditing === true &&
        record.revision < 4294967295

    const conflict =
        mutation.error?.status === 409 ||
        mutation.error?.code === 'SETTINGS_REVISION_CONFLICT'

    const dirty = SETTINGS_FIELDS[section].some(
        ({ key }) =>
            String(values[key] ?? '') !==
            String(record.values[key] ?? ''),
    )

    const disabled = !canEdit || mutation.busy || conflict

    function changeField(key, value) {
        const next = { ...values, [key]: value }

        setValues(next)
        setNotice('')
        setValidationError('')

        onDirtyChange?.(
            SETTINGS_FIELDS[section].some(
                (field) =>
                    String(next[field.key] ?? '') !==
                    String(record.values[field.key] ?? ''),
            ) || Boolean(reason.trim()),
        )
    }

    function reset() {
        setValues({ ...record.values })
        setReason('')
        setValidationError('')
        setNotice('')
        mutation.clearError()
        onDirtyChange?.(false)
    }

    function submit(event) {
        event.preventDefault()

        if (disabled || !dirty) return

        try {
            buildSettingsPayload(
                section,
                values,
                record.revision,
                reason,
            )

            setValidationError('')
            setConfirm(true)
        } catch (error) {
            setValidationError(error.message)
        }
    }

    async function save() {
        if (disabled || !dirty) return

        onBusyChange?.(true)

        try {
            const updated = await mutation.execute(
                () => settingsApi.update(
                    section,
                    values,
                    record.revision,
                    reason,
                ),
            )

            setValues({ ...updated.values })
            setReason('')
            setNotice(
                updated.changed === false
                    ? 'No configuration changes were required.'
                    : 'Configuration saved successfully.',
            )

            onDirtyChange?.(false)
            onSaved?.(updated)
        } finally {
            onBusyChange?.(false)
        }
    }

    return (
        <section className="settings-panel settings-editor">
            <div className="settings-editor-heading">
                <div>
                    <h2>{SETTINGS_LABELS[section]}</h2>

                    <p>
                        {record.persisted
                            ? `Saved revision ${record.revision}`
                            : 'Using default configuration'}
                    </p>
                </div>

                <span className="settings-revision">
                    Revision {record.revision}
                </span>
            </div>

            {capabilities.publicConfigurationIntegrated !== true && (
                <div className="settings-notice">
                    These settings can be saved, but the public
                    storefront integration is not yet active.
                </div>
            )}

            {!canEdit && (
                <div className="settings-notice">
                    Configuration editing is unavailable.
                </div>
            )}

            {conflict && (
                <div className="settings-error" role="alert">
                    <p>
                        Another update may have changed this section.
                        Reload the saved configuration before continuing.
                    </p>

                    <Button
                        variant="outline"
                        onClick={onReload}
                    >
                        Reload saved configuration
                    </Button>
                </div>
            )}

            {!conflict && mutation.error && (
                <div className="settings-error" role="alert">
                    {mutation.error.message}
                </div>
            )}

            {validationError && (
                <div className="settings-error" role="alert">
                    {validationError}
                </div>
            )}

            {notice && (
                <div className="settings-success" role="status">
                    {notice}
                </div>
            )}

            <form onSubmit={submit}>
                <div className="settings-editor-fields">
                    {SETTINGS_FIELDS[section].map((field) => (
                        <Field
                            key={field.key}
                            field={field}
                            value={values[field.key]}
                            disabled={disabled}
                            onChange={(value) =>
                                changeField(field.key, value)
                            }
                        />
                    ))}
                </div>

                {section === 'branding' && (
                    <div className="settings-brand-preview">
                        <span
                            style={{
                                backgroundColor: values.primaryColor,
                            }}
                        >
                            Primary
                        </span>

                        <span
                            style={{
                                backgroundColor: values.accentColor,
                            }}
                        >
                            Accent
                        </span>
                    </div>
                )}

                {section === 'general' && (
                    <div className="settings-notice">
                        Transaction currency: KES.
                        Display preferences do not modify accounting
                        currency or translate existing website content.
                    </div>
                )}

                <div className="settings-field">
                    <label htmlFor="settings-change-reason">
                        Reason for change
                    </label>

                    <textarea
                        id="settings-change-reason"
                        value={reason}
                        maxLength={500}
                        rows={3}
                        disabled={disabled}
                        required
                        onChange={(event) => {
                            const next = event.target.value
                            setReason(next)
                            onDirtyChange?.(
                                dirty || Boolean(next.trim()),
                            )
                        }}
                        placeholder="Explain why this configuration is changing."
                    />

                    <small>
                        Recorded in administrator change history.
                    </small>
                </div>

                <footer className="settings-editor-footer">
                    <small>
                        Last saved: {formatSettingsDate(record.updatedAt)}
                    </small>

                    <div>
                        <Button
                            variant="outline"
                            disabled={
                                mutation.busy ||
                                conflict ||
                                (!dirty && !reason)
                            }
                            onClick={reset}
                        >
                            Reset
                        </Button>

                        <Button
                            type="submit"
                            loading={mutation.busy}
                            disabled={
                                disabled ||
                                !dirty ||
                                !reason.trim()
                            }
                        >
                            Save changes
                        </Button>
                    </div>
                </footer>
            </form>

            <ConfirmDialog
                open={confirm}
                title="Save website configuration?"
                description={
                    'This update will create a new configuration ' +
                    'revision and an administrator history record.'
                }
                confirmLabel="Save configuration"
                busy={mutation.busy}
                onClose={() => setConfirm(false)}
                onConfirm={save}
            />
        </section>
    )
}
