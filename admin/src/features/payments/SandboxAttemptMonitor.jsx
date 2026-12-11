import { useEffect, useState } from 'react'
import api from '../../services/api.js'
import './SandboxAttemptMonitor.css'

export default function SandboxAttemptMonitor() {
    const [data, setData] = useState(null)
    const [error, setError] = useState(false)
    const [revision, setRevision] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        api.get('/payments/sandbox-attempts', { signal: controller.signal })
            .then(value => {
                if (!controller.signal.aborted) { setData(value); setError(false) }
            })
            .catch(() => { if (!controller.signal.aborted) setError(true) })
        return () => controller.abort()
    }, [revision])
    if (data?.enabled === false || (!data && !error)) return null
    return (
        <section className="sandbox-attempt-monitor">
            <h2>Sandbox provider attempts</h2>
            <p>Test transactions only. Not verified revenue or settled orders.</p>
            <button type="button" onClick={() => setRevision(value => value + 1)}>Refresh test attempts</button>
            {error ? <p role="alert">Test attempt data unavailable.</p> : (
                <div className="sandbox-attempt-scroll">
                    <table>
                        <thead><tr><th>Reference</th><th>Order ID</th><th>Method</th><th>Amount</th><th>State</th></tr></thead>
                        <tbody>
                            {data.items.map(item => <tr key={item.reference}>
                                <td>{item.reference}</td><td>{item.orderId}</td><td>{item.method}</td>
                                <td>{item.currency} {item.amount}</td><td>{item.state}</td>
                            </tr>)}
                        </tbody>
                    </table>
                    {data.items.length === 0 && <p>No test attempts recorded.</p>}
                </div>
            )}
        </section>
    )
}
