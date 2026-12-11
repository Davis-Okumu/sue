import { useState } from 'react'

import { accountApi } from './account.api.js'
import { useAccountMutation } from './useAccount.js'

import {
    AccountField,
    AccountNotice,
} from './AccountShared.jsx'

import './AccountProfile.css'

export default function AccountProfile({
    profile,
    onSaved,
}) {
    const [form, setForm] = useState({
        firstName: profile.firstName ?? '',
        lastName: profile.lastName ?? '',
    })

    const [success, setSuccess] = useState(false)

    const mutation = useAccountMutation()

    const dirty =
        form.firstName !== profile.firstName ||
        form.lastName !== profile.lastName

    function change(field, value) {
        setSuccess(false)

        setForm((previous) => ({
            ...previous,
            [field]: value,
        }))
    }

    async function submit(event) {
        event.preventDefault()

        if (!dirty || mutation.busy) {
            return
        }

        const result = await mutation.execute(
            () => accountApi.updateProfile(form),
        )

        if (result.ok) {
            setSuccess(true)
            await onSaved?.()
        }
    }

    return (
        <section className="account-panel account-profile-editor">
            <h2>Personal information</h2>

            <p className="account-muted">
                Update the name associated with your
                administrator account.
            </p>

            <form
                className="account-form"
                onSubmit={submit}
            >
                <div className="account-form-grid">
                    <AccountField label="First name">
                        <input
                            value={form.firstName}
                            maxLength={100}
                            autoComplete="given-name"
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
                            autoComplete="family-name"
                            required
                            disabled={mutation.busy}
                            onChange={(event) => change(
                                'lastName',
                                event.target.value,
                            )}
                        />
                    </AccountField>
                </div>

                <AccountField label="Email address">
                    <input
                        type="email"
                        value={profile.email}
                        readOnly
                    />
                </AccountField>

                <p className="account-muted">
                    Email changes are not supported by the
                    current account management API.
                </p>

                <AccountNotice type="error">
                    {mutation.error}
                </AccountNotice>

                <AccountNotice type="success">
                    {success ? 'Profile updated.' : null}
                </AccountNotice>

                <div className="account-actions">
                    <button
                        type="button"
                        className="account-button account-button--secondary"
                        disabled={!dirty || mutation.busy}
                        onClick={() => setForm({
                            firstName: profile.firstName,
                            lastName: profile.lastName,
                        })}
                    >
                        Reset
                    </button>

                    <button
                        type="submit"
                        className="account-button"
                        disabled={!dirty || mutation.busy}
                    >
                        {mutation.busy
                            ? 'Saving...'
                            : 'Save profile'}
                    </button>
                </div>
            </form>
        </section>
    )
}
