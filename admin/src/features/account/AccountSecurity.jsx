import { useState } from 'react'

import {
    useAdminAuth,
} from '../auth/useAdminAuth.js'

import {
    buildPasswordPayload,
} from './account.validation.js'

import {
    useAccountMutation,
} from './useAccount.js'

import {
    AccountField,
    AccountNotice,
} from './AccountShared.jsx'

import './AccountSecurity.css'

const EMPTY_FORM = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
}

export default function AccountSecurity() {
    const { changePassword } = useAdminAuth()

    const [form, setForm] = useState(EMPTY_FORM)

    const mutation = useAccountMutation()

    function change(field, value) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }))
    }

    async function submit(event) {
        event.preventDefault()

        if (mutation.busy) {
            return
        }

        await mutation.execute(async () => {
            const payload = buildPasswordPayload(form)

            setForm(EMPTY_FORM)

            return changePassword(payload)
        })
    }

    return (
        <div className="account-security">
            <section className="account-panel">
                <h2>Change password</h2>

                <p className="account-muted">
                    Verify your existing password before
                    choosing a new password.
                </p>

                <AccountNotice>
                    A successful password change requires
                    you to sign in again.
                </AccountNotice>

                <form
                    className="account-form"
                    onSubmit={submit}
                >
                    <AccountField label="Current password">
                        <input
                            type="password"
                            autoComplete="current-password"
                            value={form.currentPassword}
                            disabled={mutation.busy}
                            required
                            onChange={(event) => change(
                                'currentPassword',
                                event.target.value,
                            )}
                        />
                    </AccountField>

                    <AccountField label="New password">
                        <input
                            type="password"
                            autoComplete="new-password"
                            minLength={12}
                            value={form.newPassword}
                            disabled={mutation.busy}
                            required
                            onChange={(event) => change(
                                'newPassword',
                                event.target.value,
                            )}
                        />
                    </AccountField>

                    <AccountField label="Confirm new password">
                        <input
                            type="password"
                            autoComplete="new-password"
                            value={form.confirmPassword}
                            disabled={mutation.busy}
                            required
                            onChange={(event) => change(
                                'confirmPassword',
                                event.target.value,
                            )}
                        />
                    </AccountField>

                    <p className="account-muted">
                        Use a unique password of at least
                        12 characters. The server applies
                        additional password validation.
                    </p>

                    <AccountNotice type="error">
                        {mutation.error}
                    </AccountNotice>

                    <div className="account-actions">
                        <button
                            type="submit"
                            className="account-button"
                            disabled={mutation.busy}
                        >
                            {mutation.busy
                                ? 'Changing password...'
                                : 'Change password'}
                        </button>
                    </div>
                </form>
            </section>

            <section className="account-panel">
                <h2>Multi-factor authentication</h2>

                <span className="account-status">
                    Not implemented
                </span>

                <p>
                    MFA enrollment, login enforcement and
                    recovery codes require additional
                    authentication infrastructure.
                </p>

                <p className="account-muted">
                    No enrollment controls are available
                    until the server supports these features.
                </p>
            </section>
        </div>
    )
}
