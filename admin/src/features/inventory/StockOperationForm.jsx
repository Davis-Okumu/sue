import { useRef, useState } from 'react'

import Button from '../../components/common/Button.jsx'

import {
    createOperationKey,
    formatQuantity,
    getErrorMessage,
    validateStockOperation,
} from './inventory.utils.js'

import { useStockMutation } from './useInventory.js'

import './StockOperationForm.css'

export default function StockOperationForm({
    book,
    onSuccess,
    onClose,
}) {
    const [operation, setOperation] = useState('restock')
    const [quantity, setQuantity] = useState('')
    const [reason, setReason] = useState('')
    const [prepared, setPrepared] = useState(null)
    const [error, setError] = useState(null)
    const [confirmed, setConfirmed] = useState(false)
    const [attempted, setAttempted] = useState(false)

    const pending = useRef(false)
    const { busy, submit } = useStockMutation()

    function prepare(event) {
        event.preventDefault()

        if (prepared || pending.current) return

        setError(null)

        try {
            const validated = validateStockOperation({
                operation,
                quantity,
                reason,
                book,
            })

            setPrepared({
                ...validated,
                body: {
                    ...validated.body,
                    idempotencyKey: createOperationKey(),
                },
            })

            setConfirmed(false)
        } catch (failure) {
            setError(getErrorMessage(failure))
        }
    }

    async function execute() {
        if (!prepared || !confirmed || pending.current) return

        pending.current = true
        setAttempted(true)
        setError(null)

        try {
            const result = await submit(book.bookId, prepared)

            onSuccess(result)
        } catch (failure) {
            setError(
                `${getErrorMessage(failure)} ` +
                'The original operation identifier has been preserved. ' +
                'Retry this same operation rather than creating another.',
            )
        } finally {
            pending.current = false
        }
    }

    return (
        <section className="stock-operation-form">
            <div className="stock-operation-heading">
                <h3>Record stock operation</h3>
                <p>{book.title}</p>
            </div>

            <div className="stock-operation-balances">
                <div>
                    <span>Available</span>
                    <strong>
                        {formatQuantity(book.availableQuantity)}
                    </strong>
                </div>

                <div>
                    <span>Reserved</span>
                    <strong>
                        {formatQuantity(book.reservedQuantity)}
                    </strong>
                </div>
            </div>

            <form onSubmit={prepare}>
                <fieldset disabled={busy || Boolean(prepared)}>
                    <label>
                        Operation
                        <select
                            value={operation}
                            onChange={(event) =>
                                setOperation(event.target.value)
                            }
                        >
                            <option value="restock">Restock</option>
                            <option value="increase">
                                Increase stock adjustment
                            </option>
                            <option value="decrease">
                                Decrease stock adjustment
                            </option>
                            <option value="damage">
                                Record damaged stock
                            </option>
                            <option value="loss">
                                Record lost stock
                            </option>
                        </select>
                    </label>

                    <label>
                        Quantity
                        <input
                            type="number"
                            min="1"
                            max="4294967295"
                            step="1"
                            required
                            value={quantity}
                            onChange={(event) =>
                                setQuantity(event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Reason
                        <textarea
                            rows={4}
                            maxLength={500}
                            required
                            value={reason}
                            onChange={(event) =>
                                setReason(event.target.value)
                            }
                            placeholder="Explain why stock is changing"
                        />
                    </label>

                    <small>
                        {reason.length}/500 characters
                    </small>
                </fieldset>

                {!prepared && (
                    <div className="stock-operation-actions">
                        <Button
                            variant="secondary"
                            onClick={onClose}
                        >
                            Cancel
                        </Button>

                        <Button type="submit">
                            Review operation
                        </Button>
                    </div>
                )}
            </form>

            {prepared && (
                <div className="stock-operation-review">
                    <h4>Confirm inventory change</h4>

                    <dl>
                        <dt>Current available stock</dt>
                        <dd>
                            {formatQuantity(book.availableQuantity)}
                        </dd>

                        <dt>Quantity change</dt>
                        <dd>
                            {prepared.delta > 0 ? '+' : ''}
                            {formatQuantity(prepared.delta)}
                        </dd>

                        <dt>Estimated resulting stock</dt>
                        <dd>
                            {formatQuantity(prepared.resulting)}
                        </dd>
                    </dl>

                    <p>
                        The server will validate current stock again.
                        Reserved quantities will not be directly changed.
                    </p>

                    <label className="stock-operation-confirm">
                        <input
                            type="checkbox"
                            checked={confirmed}
                            disabled={busy || attempted}
                            onChange={(event) =>
                                setConfirmed(event.target.checked)
                            }
                        />

                        I confirm this inventory change.
                    </label>

                    <div className="stock-operation-actions">
                        {!attempted && (
                            <Button
                                variant="secondary"
                                disabled={busy}
                                onClick={() => {
                                    setPrepared(null)
                                    setConfirmed(false)
                                    setError(null)
                                }}
                            >
                                Edit
                            </Button>
                        )}

                        <Button
                            variant={
                                prepared.delta < 0
                                    ? 'danger'
                                    : 'primary'
                            }
                            disabled={!confirmed || busy}
                            loading={busy}
                            onClick={execute}
                        >
                            {attempted
                                ? 'Retry same operation'
                                : 'Confirm stock change'}
                        </Button>
                    </div>

                    {attempted && error && (
                        <p className="stock-operation-warning">
                            Do not repeat this change as a new
                            operation until its outcome is verified
                            in movement history.
                        </p>
                    )}
                </div>
            )}

            {error && (
                <div
                    role="alert"
                    className="stock-operation-error"
                >
                    {error}
                </div>
            )}
        </section>
    )
}
