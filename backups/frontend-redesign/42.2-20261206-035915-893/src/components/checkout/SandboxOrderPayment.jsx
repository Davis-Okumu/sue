import { useEffect, useRef, useState } from 'react'
import { apiGet, apiPost } from '../../services/api.js'
import './SandboxOrderPayment.css'

export default function SandboxOrderPayment({ orderId }) {
    const [config, setConfig] = useState(null)
    const [method, setMethod] = useState('')
    const [result, setResult] = useState(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const active = useRef(null)
    const path = '/payments/sandbox/orders/' + encodeURIComponent(orderId)

    useEffect(() => {
        const controller = new AbortController()
        apiGet(path + '/config', { signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setConfig(data) })
            .catch(() => {})
        return () => {
            controller.abort()
            active.current?.abort()
        }
    }, [path])

    async function action(operation) {
        if (active.current) return
        const controller = new AbortController()
        active.current = controller
        setBusy(true)
        setError('')
        try {
            const csrf = await apiGet('/auth/csrf', { signal: controller.signal })
            const token = csrf?.csrfToken ?? csrf?.token
            if (!token) throw new Error('Secure request initialization failed.')
            const data = await apiPost(path + '/' + operation,
                operation === 'initiate' ? { method } : {}, {
                    signal: controller.signal, headers: { 'X-CSRF-Token': token },
                })
            if (!controller.signal.aborted) setResult(previous => ({
                ...previous, ...data,
                checkoutUrl: data.checkoutUrl ?? (data.state === 'submitted' ? previous?.checkoutUrl : null),
            }))
        } catch (err) {
            if (!controller.signal.aborted) setError(err.message || 'Test request failed.')
        } finally {
            if (active.current === controller) {
                active.current = null
                if (!controller.signal.aborted) setBusy(false)
            }
        }
    }

    if (!config?.enabled) return null
    let checkoutUrl = null
    try {
        const url = new URL(result?.checkoutUrl)
        if (url.origin === 'https://checkout.paystack.com' && !url.username && !url.password) checkoutUrl = url.href
    } catch { /* no redirect */ }
    return (
        <section className="sue-sandbox-payment">
            <h2>Sandbox payment test</h2>
            <p>Designated test order only. No real money or order settlement. Never enter real card or account details.</p>
            {config.methods.length > 0 ? (
                <>
                    <label>Test method
                        <select value={method} onChange={event => setMethod(event.target.value)} disabled={busy}>
                            <option value="">Choose a test method</option>
                            {config.methods.map(item => <option key={item} value={item}>{item === 'mpesa' ? 'M-Pesa sandbox' : 'Card sandbox'}</option>)}
                        </select>
                    </label>
                    <button type="button" disabled={busy || !method} onClick={() => action('initiate')}>Start or resume test</button>
                    <button type="button" disabled={busy} onClick={() => action('verify')}>Check test status</button>
                </>
            ) : <p>No sandbox providers configured.</p>}
            {error && <p role="alert">{error}</p>}
            {result && <div role="status">
                <p>Test status: <strong>{result.state}</strong></p>
                <p>Order settlement: not performed.</p>
                {checkoutUrl && result.state === 'submitted' && <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">Open hosted test checkout</a>}
            </div>}
        </section>
    )
}
