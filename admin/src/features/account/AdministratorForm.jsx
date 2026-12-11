import { useState } from 'react'

import { accountApi } from './account.api.js'

import {
    useAccountMutation,
} from './useAccount.js'

import {
    AccountField,
    AccountNotice,
} from './AccountShared.jsx'

import './AdministratorForm.css'

const EMPTY_FORM = {
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    currentPassword: '',
}

export default function AdministratorForm({
    onCreated,
    onCancel,
}) {
    const [form, setForm] = useState(EMPTY_FORM)
    const [confirmed, setConfirmed] = useState(false)

    const mutation = useAccountMutation()

    function change(field, value) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }))
    }

    async function submit(event) {
        event.preventDefault()

        if (!confirmed || mutation.busy) {
            return
        }

        const payload = { ...form }

        setForm((previous) => ({
            ...previous,
            password: '',
            confirmPassword: '',
            currentPassword: '',
        }))

        const result = await mutation.execute(
            () => accountApi.createAdministrator(payload),
        )

        if (result.ok) {
            setForm(EMPTY_FORM)
            await onCreated?.(result.data)
        }
    }

    return (
        <section className="account-panel administrator-form">
            <h2>Create administrator</h2>

            <AccountNotice>
                New administrator accounts receive full
                administrative access. Only create accounts
                for authorized personnel.
            </AccountNotice>

            <form
                className="account-form"
                onSubmit={submit}
            >
                <div className="account-form-grid">
                    <AccountField label="First name">
                        <input
                            value={form.firstName}
                            maxLength={100}
                            required
                            disabled={mutation.busy}
                            onChange={(event) => change(
                                'firstName',
                                event.target.value,
                            )}
                        />
                    </AccountField>

                    <AccountField label="Last name">
                        <input
                            value={form.lastName}
                            maxLength={100}
                            required
                            disabled={mutation.busy}
                            onChange={(event) => change(
                                'lastName',
                                event.target.value,
                            )}
                        />
                    </AccountField>
                </div>

                <AccountField label="Administrator email">
                    <input
                        type="email"
                        autoComplete="off"
                        value={form.email}
                        maxLength={254}
                        required
                        disabled={mutation.busy}
                        onChange={(event) => change(
                            'email',
                            event.target.value,
                        )}
                    />
                </AccountField>

                <AccountField label="Initial password">
                    <input
                        type="password"
                        autoComplete="new-password"
                        value={form.password}
                        minLength={12}
                        required
                        disabled={mutation.busy}
                        onChange={(event) => change(
                            'password',
                            event.target.value,
                        )}
                    />
                </AccountField>

                <AccountField label="Confirm initial password">
                    <input
                        type="password"
                        autoComplete="new-password"
                        value={form.confirmPassword}
                        required
                        disabled={mutation.busy}
                        onChange={(event) => change(
                            'confirmPassword',
                            event.target.value,
                        )}
                    />
                </AccountField>

                <AccountField label="Your current password">
                    <input
                        type="password"
                        autoComplete="current-password"
                        value={form.currentPassword}
                        required
                        disabled={mutation.busy}
                        onChange={(event) => change(
                            'currentPassword',
                            event.target.value,
                        )}
                    />
                </AccountField>

                <label className="administrator-confirmation">
                    <input
                        type="checkbox"
                        checked={confirmed}
                        disabled={mutation.busy}
                        onChange={(event) => setConfirmed(
                            event.target.checked,
                        )}
                    />

                    <span>
                        I authorize this account to receive
                        full administrator access.
                    </span>
                </label>

                <AccountNotice type="error">
                    {mutation.error}
                </AccountNotice>

                <div className="account-actions">
                    <button
                        type="button"
                        className="account-button account-button--secondary"
                        disabled={mutation.busy}
                        onClick={onCancel}
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        className="account-button"
                        disabled={!confirmed || mutation.busy}
                    >
                        {mutation.busy
                            ? 'Creating...'
                            : 'Create administrator'}
                    </button>
                </div>
            </form>
        </section>
    )
}
