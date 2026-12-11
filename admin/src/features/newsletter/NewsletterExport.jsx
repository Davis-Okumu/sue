import {
    useId,
    useRef,
    useState,
} from 'react'

import {
    useNewsletterExport,
} from './useNewsletter.js'

import {
    NEWSLETTER_EXPORT_SIZES,
    formatNewsletterCount,
    getNewsletterErrorMessage,
    isNewsletterAbortError,
} from './newsletter.utils.js'

import {
    validateNewsletterExportOptions,
} from './newsletter.validation.js'

import './NewsletterExport.css'

/* =========================================================
   SUE ADMIN - NEWSLETTER CSV EXPORT MANAGEMENT
========================================================= */

function ExportIcon({
    name,
    size = 20,
}) {
    let content

    switch (name) {
        case 'download':
            content = (
                <>
                    <path d="M12 3v12m-5-5 5 5 5-5" />
                    <path d="M4 16v4h16v-4" />
                </>
            )
            break

        case 'file':
            content = (
                <>
                    <path d="M6 3h8l4 4v14H6z" />
                    <path d="M14 3v5h4M9 12h6M9 16h6" />
                </>
            )
            break

        case 'shield':
            content = (
                <>
                    <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z" />
                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        case 'arrow':
            content = (
                <path d="M4 12h16m-6-6 6 6-6 6" />
            )
            break

        case 'check':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        case 'refresh':
            content = (
                <>
                    <path d="M20 7v5h-5M4 17v-5h5" />
                    <path d="M6 8a7 7 0 0 1 12-2l2 6M4 12l2 6a7 7 0 0 0 12-2" />
                </>
            )
            break

        case 'lock':
            content = (
                <>
                    <rect x="5" y="10" width="14" height="11" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </>
            )
            break

        case 'close':
            content = (
                <path d="m6 6 12 12M18 6 6 18" />
            )
            break

        default:
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v6M12 16h.01" />
                </>
            )
    }

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            {content}
        </svg>
    )
}

/* =========================================================
   1. PRESENTATION UTILITIES
========================================================= */

function formatFileSize(bytes) {
    if (
        !Number.isFinite(bytes) ||
        bytes < 0
    ) {
        return 'Unavailable'
    }

    if (bytes < 1024) {
        return `${bytes} B`
    }

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`
    }

    return `${(
        bytes / (1024 * 1024)
    ).toFixed(2)} MB`
}

function ExportField({
    label,
    value,
}) {
    return (
        <div className="newsletter-export__field">
            <dt>{label}</dt>

            <dd>
                {value === null ||
                value === undefined ||
                value === ''
                    ? 'Unavailable'
                    : value}
            </dd>
        </div>
    )
}

function ExportButton({
    children,
    icon,
    primary = false,
    danger = false,
    disabled = false,
    onClick,
    type = 'button',
}) {
    let className = 'newsletter-export__button'

    if (primary) {
        className += ' newsletter-export__button--primary'
    }

    if (danger) {
        className += ' newsletter-export__button--danger'
    }

    return (
        <button
            type={type}
            className={className}
            disabled={disabled}
            onClick={onClick}
        >
            {icon && (
                <ExportIcon
                    name={icon}
                    size={17}
                />
            )}

            {children}
        </button>
    )
}

/* =========================================================
   2. EXPORT ACCESS
========================================================= */

function ExportAccessDenied() {
    return (
        <section className="newsletter-export">
            <div className="newsletter-export__access">
                <span className="newsletter-export__large-icon">
                    <ExportIcon
                        name="lock"
                        size={28}
                    />
                </span>

                <h3>Export access unavailable</h3>

                <p>
                    Your current access does not permit
                    newsletter subscriber exports.
                </p>
            </div>
        </section>
    )
}

/* =========================================================
   3. HEADER
========================================================= */

function ExportHeader() {
    return (
        <header className="newsletter-export__header">
            <span className="newsletter-export__heading-icon">
                <ExportIcon
                    name="download"
                    size={25}
                />
            </span>

            <div>
                <span className="newsletter-export__eyebrow">
                    Subscriber data
                </span>

                <h2>Newsletter CSV export</h2>

                <p>
                    Generate CSV files containing subscribers
                    who satisfy the server's marketing
                    eligibility requirements.
                </p>
            </div>
        </header>
    )
}

/* =========================================================
   4. PRIVACY AND ELIGIBILITY
========================================================= */

function ExportPrivacyNotice() {
    return (
        <aside className="newsletter-export__notice">
            <span className="newsletter-export__notice-icon">
                <ExportIcon
                    name="shield"
                    size={23}
                />
            </span>

            <div>
                <h3>Consent and data protection</h3>

                <p>
                    Marketing eligibility is determined by
                    the backend at the time each export
                    batch is requested.
                </p>

                <ul>
                    <li>
                        Only eligible subscribed records
                        are included.
                    </li>

                    <li>
                        Recorded consent and the required
                        consent version are enforced by
                        the backend.
                    </li>

                    <li>
                        Pending and unsubscribed records
                        are excluded from the marketing
                        export.
                    </li>

                    <li>
                        Exported files contain personal
                        information and must be handled
                        securely.
                    </li>
                </ul>

                <p>
                    Recheck current marketing eligibility
                    before using previously downloaded
                    subscriber data.
                </p>
            </div>
        </aside>
    )
}

/* =========================================================
   5. EXPORT CONFIGURATION
========================================================= */

function ExportConfiguration({
    options,
    busy,
    hasResult,
    confirmed,
    onConfirmedChange,
    onOptionsChange,
    onGenerate,
}) {
    const batchSizeId = useId()
    const confirmationId = useId()
    const descriptionId = useId()

    const validation =
        validateNewsletterExportOptions(options)

    const limitError =
        validation.errors?.limit

    return (
        <form
            className="newsletter-export__panel"
            onSubmit={(event) => {
                event.preventDefault()

                if (
                    !busy &&
                    !hasResult &&
                    confirmed &&
                    validation.valid
                ) {
                    onGenerate()
                }
            }}
        >
            <div className="newsletter-export__panel-heading">
                <span className="newsletter-export__step">
                    01
                </span>

                <div>
                    <h3>Configure export</h3>

                    <p>
                        Choose the maximum number of
                        records in each CSV batch.
                    </p>
                </div>
            </div>

            <div className="newsletter-export__control">
                <label htmlFor={batchSizeId}>
                    Records per batch
                </label>

                <select
                    id={batchSizeId}
                    value={options.limit}
                    disabled={busy || hasResult}
                    aria-describedby={descriptionId}
                    aria-invalid={Boolean(limitError)}
                    onChange={(event) => {
                        onOptionsChange({
                            ...options,
                            limit: Number(event.target.value),
                            afterId: '',
                        })
                    }}
                >
                    {NEWSLETTER_EXPORT_SIZES.map(
                        (size) => (
                            <option
                                key={size}
                                value={size}
                            >
                                {formatNewsletterCount(size)}
                                {' records'}
                            </option>
                        ),
                    )}
                </select>

                <p
                    id={descriptionId}
                    className="newsletter-export__muted"
                >
                    The first batch starts at the beginning
                    of the eligible subscriber export.
                    Later batches use a server-provided cursor.
                </p>

                {limitError && (
                    <p
                        className="newsletter-export__field-error"
                        role="alert"
                    >
                        {limitError}
                    </p>
                )}
            </div>

            <div className="newsletter-export__format">
                <span className="newsletter-export__file-icon">
                    <ExportIcon name="file" />
                </span>

                <div>
                    <strong>CSV file</strong>

                    <span>
                        Comma-separated values
                    </span>
                </div>

                <span className="newsletter-export__file-tag">
                    .csv
                </span>
            </div>

            <label
                htmlFor={confirmationId}
                className="newsletter-export__confirmation"
            >
                <input
                    id={confirmationId}
                    type="checkbox"
                    checked={confirmed}
                    disabled={busy || hasResult}
                    onChange={(event) => {
                        onConfirmedChange(
                            event.target.checked,
                        )
                    }}
                />

                <span>
                    I confirm that this export is required
                    for an authorized purpose and that
                    subscriber information will be
                    handled securely.
                </span>
            </label>

            <div className="newsletter-export__actions">
                <ExportButton
                    type="submit"
                    icon="file"
                    primary
                    disabled={
                        busy ||
                        hasResult ||
                        !confirmed ||
                        !validation.valid
                    }
                >
                    Generate CSV
                </ExportButton>
            </div>

            {hasResult && (
                <p className="newsletter-export__muted">
                    Reset the current export before
                    changing the batch size or starting
                    another export.
                </p>
            )}
        </form>
    )
}

/* =========================================================
   6. REQUEST PROGRESS
========================================================= */

function ExportProgress({
    cancelling,
    onCancel,
}) {
    return (
        <div
            className="newsletter-export__progress"
            role="status"
        >
            <span
                className="newsletter-export__spinner"
                aria-hidden="true"
            />

            <div className="newsletter-export__progress-content">
                <strong>
                    {cancelling
                        ? 'Cancelling export...'
                        : 'Generating CSV batch...'}
                </strong>

                <p>
                    {cancelling
                        ? 'Waiting for the request to finish cancelling.'
                        : 'The server is preparing eligible subscriber records.'}
                </p>
            </div>

            <ExportButton
                icon="close"
                disabled={cancelling}
                onClick={onCancel}
            >
                Cancel
            </ExportButton>
        </div>
    )
}

/* =========================================================
   7. ERROR AND CANCELLATION FEEDBACK
========================================================= */

function ExportError({
    message,
    cancelled,
    canRetry,
    busy,
    onRetry,
    onDismiss,
}) {
    return (
        <div
            className={
                cancelled
                    ? 'newsletter-export__feedback newsletter-export__feedback--neutral'
                    : 'newsletter-export__feedback newsletter-export__feedback--error'
            }
            role={cancelled ? 'status' : 'alert'}
        >
            <ExportIcon
                name={cancelled ? 'close' : 'alert'}
                size={23}
            />

            <div className="newsletter-export__feedback-content">
                <h4>
                    {cancelled
                        ? 'Export cancelled'
                        : 'Export operation unsuccessful'}
                </h4>

                <p>
                    {message}
                </p>

                <div className="newsletter-export__actions">
                    {canRetry && (
                        <ExportButton
                            icon="refresh"
                            disabled={busy}
                            onClick={onRetry}
                        >
                            Retry request
                        </ExportButton>
                    )}

                    <ExportButton
                        disabled={busy}
                        onClick={onDismiss}
                    >
                        Dismiss
                    </ExportButton>
                </div>
            </div>
        </div>
    )
}

/* =========================================================
   8. CONTINUATION STATE
========================================================= */

function ExportContinuation({
    continuation,
    downloaded,
}) {
    if (!continuation.known) {
        return (
            <div className="newsletter-export__continuation newsletter-export__continuation--warning">
                <ExportIcon name="alert" />

                <div>
                    <strong>
                        Continuation metadata unavailable
                    </strong>

                    <p>
                        The browser could not verify whether
                        additional records are available.
                        This batch may be downloaded, but
                        automatic continuation is disabled.
                    </p>
                </div>
            </div>
        )
    }

    if (continuation.hasMore === true) {
        return (
            <div className="newsletter-export__continuation">
                <ExportIcon name="arrow" />

                <div>
                    <strong>
                        Additional records available
                    </strong>

                    <p>
                        {downloaded
                            ? 'You may now request the next batch using the verified server cursor.'
                            : 'Download the current batch before requesting the next batch.'}
                    </p>
                </div>
            </div>
        )
    }

    if (continuation.complete === true) {
        return (
            <div className="newsletter-export__continuation newsletter-export__continuation--success">
                <ExportIcon name="check" />

                <div>
                    <strong>
                        Final batch reached
                    </strong>

                    <p>
                        The server reports no additional
                        eligible records for this export
                        sequence.
                    </p>

                    {!downloaded && (
                        <p>
                            Download this final batch to
                            retain its contents.
                        </p>
                    )}
                </div>
            </div>
        )
    }

    return (
        <div className="newsletter-export__continuation newsletter-export__continuation--warning">
            <ExportIcon name="alert" />

            <div>
                <strong>
                    Export completion not established
                </strong>

                <p>
                    No verified continuation action
                    is currently available.
                </p>
            </div>
        </div>
    )
}

/* =========================================================
   9. EXPORT RESULT
========================================================= */

function ExportResult({
    result,
    downloaded,
    continuation,
    canContinue,
    busy,
    onDownload,
    onContinue,
}) {
    if (!result) {
        return (
            <div className="newsletter-export__empty">
                <span className="newsletter-export__large-icon">
                    <ExportIcon
                        name="file"
                        size={30}
                    />
                </span>

                <h4>No CSV generated</h4>

                <p>
                    Configure and confirm an export
                    to prepare your first CSV batch.
                </p>
            </div>
        )
    }

    return (
        <div className="newsletter-export__result">
            <div className="newsletter-export__result-header">
                <span className="newsletter-export__result-icon">
                    <ExportIcon
                        name="file"
                        size={26}
                    />
                </span>

                <div className="newsletter-export__result-name">
                    <strong>
                        {result.filename}
                    </strong>

                    <span>
                        CSV export batch
                    </span>
                </div>

                <span className="newsletter-export__ready-tag">
                    Ready
                </span>
            </div>

            <dl className="newsletter-export__metadata">
                <ExportField
                    label="Records returned"
                    value={
                        result.count === null ||
                        result.count === undefined
                            ? 'Not provided'
                            : formatNewsletterCount(
                                result.count,
                            )
                    }
                />

                <ExportField
                    label="Requested batch size"
                    value={formatNewsletterCount(
                        result.requestedLimit,
                    )}
                />

                <ExportField
                    label="File size"
                    value={formatFileSize(
                        result.blob?.size,
                    )}
                />

                <ExportField
                    label="Export position"
                    value={
                        result.requestedAfterId
                            ? 'Continuation batch'
                            : 'First batch'
                    }
                />

                <ExportField
                    label="Requested cursor"
                    value={
                        result.requestedAfterId ??
                        'Beginning'
                    }
                />

                <ExportField
                    label="Next cursor"
                    value={
                        continuation.known &&
                        continuation.hasMore === true
                            ? continuation.nextCursor
                            : 'Not available'
                    }
                />

                <ExportField
                    label="Additional records"
                    value={
                        continuation.known
                            ? continuation.hasMore
                                ? 'Available'
                                : 'None reported'
                            : 'Unknown'
                    }
                />

                <ExportField
                    label="Download status"
                    value={
                        downloaded
                            ? 'Browser download initiated'
                            : 'Not downloaded'
                    }
                />
            </dl>

            {result.count === 0 && (
                <div className="newsletter-export__zero">
                    <ExportIcon name="alert" />

                    <p>
                        The server returned zero eligible
                        subscriber records for this batch.
                        The CSV may contain only its headers.
                    </p>
                </div>
            )}

            <ExportContinuation
                continuation={continuation}
                downloaded={downloaded}
            />

            <div className="newsletter-export__actions">
                <ExportButton
                    icon="download"
                    primary
                    disabled={busy}
                    onClick={onDownload}
                >
                    {downloaded
                        ? 'Download again'
                        : 'Download CSV'}
                </ExportButton>

                {continuation.known &&
                    continuation.hasMore === true && (
                        <ExportButton
                            icon="arrow"
                            disabled={
                                busy ||
                                !canContinue
                            }
                            onClick={onContinue}
                        >
                            Generate next batch
                        </ExportButton>
                    )}
            </div>

            {downloaded && (
                <p
                    className="newsletter-export__download-note"
                    role="status"
                >
                    The browser download was initiated.
                    Confirm that the file has been saved
                    successfully before continuing.
                </p>
            )}
        </div>
    )
}

/* =========================================================
   10. EXPORT WORKSPACE
========================================================= */

function ExportWorkspace() {
    const {
        options,
        setOptions,
        result,
        downloaded,
        continuation,
        canContinue,
        busy,
        error,
        errorMessage,
        clearError,
        startExport,
        continueExport,
        downloadCurrent,
        cancel,
        reset,
    } = useNewsletterExport()

    const [confirmed, setConfirmed] =
        useState(false)

    const [cancelling, setCancelling] =
        useState(false)

    const [localError, setLocalError] =
        useState('')

    const [failedAction, setFailedAction] =
        useState(null)

    const [resetRequested, setResetRequested] =
        useState(false)

    const operationRef = useRef(false)
    const cancellationRef = useRef(false)

    const cancelled =
        Boolean(error) &&
        (
            isNewsletterAbortError(error) ||
            cancellationRef.current
        )

    const displayedError =
        localError ||
        (
            cancelled
                ? 'The export request was cancelled. Any previous successful batch remains available.'
                : errorMessage
        )

    function dismissError() {
        setLocalError('')
        setFailedAction(null)
        cancellationRef.current = false
        clearError()
    }

    function handleOptionsChange(nextOptions) {
        if (
            busy ||
            result ||
            operationRef.current
        ) {
            return
        }

        setOptions(nextOptions)
        setConfirmed(false)
        dismissError()
    }

    async function runExport(action) {
        if (
            busy ||
            operationRef.current ||
            !confirmed
        ) {
            return
        }

        if (
            action === 'continue' &&
            !canContinue
        ) {
            return
        }

        if (
            action === 'start' &&
            result
        ) {
            return
        }

        if (action === 'start') {
            const validation =
                validateNewsletterExportOptions(
                    options,
                )

            if (!validation.valid) {
                setLocalError(
                    'Review the export configuration.',
                )
                return
            }
        }

        operationRef.current = true
        cancellationRef.current = false

        setLocalError('')
        setFailedAction(null)
        setCancelling(false)

        clearError()

        try {
            if (action === 'continue') {
                await continueExport()
            } else {
                await startExport(options)
            }
        } catch (failure) {
            setFailedAction(action)

            if (
                !isNewsletterAbortError(failure) &&
                !cancellationRef.current
            ) {
                setLocalError(
                    getNewsletterErrorMessage(
                        failure,
                    ),
                )
            }
        } finally {
            operationRef.current = false
            setCancelling(false)
        }
    }

    function handleCancel() {
        if (
            !busy ||
            cancelling ||
            !operationRef.current
        ) {
            return
        }

        cancellationRef.current = true
        setCancelling(true)

        cancel()
    }

    function handleDownload() {
        if (
            busy ||
            !result ||
            operationRef.current
        ) {
            return
        }

        setLocalError('')

        try {
            downloadCurrent()
        } catch (failure) {
            setLocalError(
                getNewsletterErrorMessage(failure),
            )
        }
    }

    function handleRetry() {
        if (
            busy ||
            !confirmed ||
            !failedAction
        ) {
            return
        }

        if (
            failedAction === 'continue' &&
            !canContinue
        ) {
            return
        }

        void runExport(failedAction)
    }

    function handleReset() {
        if (
            busy ||
            operationRef.current
        ) {
            return
        }

        if (reset()) {
            setConfirmed(false)
            setCancelling(false)
            setResetRequested(false)

            dismissError()
        }
    }

    const canRetry =
        confirmed &&
        !busy &&
        (
            (
                failedAction === 'start' &&
                !result
            ) ||
            (
                failedAction === 'continue' &&
                canContinue
            )
        )

    return (
        <section
            className="newsletter-export"
            aria-busy={busy}
        >
            <ExportHeader />

            <ExportPrivacyNotice />

            {busy && (
                <ExportProgress
                    cancelling={cancelling}
                    onCancel={handleCancel}
                />
            )}

            {!busy && displayedError && (
                <ExportError
                    message={displayedError}
                    cancelled={cancelled}
                    canRetry={canRetry}
                    busy={busy}
                    onRetry={handleRetry}
                    onDismiss={dismissError}
                />
            )}

            <div className="newsletter-export__layout">
                <ExportConfiguration
                    options={options}
                    busy={busy}
                    hasResult={Boolean(result)}
                    confirmed={confirmed}
                    onConfirmedChange={setConfirmed}
                    onOptionsChange={handleOptionsChange}
                    onGenerate={() => {
                        void runExport('start')
                    }}
                />

                <section className="newsletter-export__panel">
                    <div className="newsletter-export__panel-heading">
                        <span className="newsletter-export__step">
                            02
                        </span>

                        <div>
                            <h3>Export result</h3>

                            <p>
                                Review and download the
                                current CSV batch.
                            </p>
                        </div>
                    </div>

                    <ExportResult
                        result={result}
                        downloaded={downloaded}
                        continuation={continuation}
                        canContinue={canContinue}
                        busy={busy}
                        onDownload={handleDownload}
                        onContinue={() => {
                            void runExport('continue')
                        }}
                    />
                </section>
            </div>

            <section className="newsletter-export__panel">
                <div className="newsletter-export__panel-heading">
                    <span className="newsletter-export__step">
                        03
                    </span>

                    <div>
                        <h3>Export session</h3>

                        <p>
                            Clear the current export and
                            begin a new session when required.
                        </p>
                    </div>
                </div>

                {resetRequested ? (
                    <div className="newsletter-export__reset-confirmation">
                        <h4>Reset current export?</h4>

                        <p>
                            This clears the current CSV
                            batch from the interface and
                            resets the export configuration.
                            Previously downloaded files
                            will not be deleted.
                        </p>

                        {result && !downloaded && (
                            <p>
                                The current batch has not
                                been downloaded.
                            </p>
                        )}

                        <div className="newsletter-export__actions">
                            <ExportButton
                                disabled={busy}
                                onClick={() => {
                                    setResetRequested(false)
                                }}
                            >
                                Keep export
                            </ExportButton>

                            <ExportButton
                                danger
                                disabled={busy}
                                onClick={handleReset}
                            >
                                Confirm reset
                            </ExportButton>
                        </div>
                    </div>
                ) : (
                    <div className="newsletter-export__actions">
                        <ExportButton
                            icon="refresh"
                            disabled={busy}
                            onClick={() => {
                                setResetRequested(true)
                            }}
                        >
                            Reset export
                        </ExportButton>
                    </div>
                )}

                <p className="newsletter-export__muted">
                    CSV data is held temporarily in the
                    active export workspace. Exporting
                    multiple batches does not create a
                    fixed database snapshot. Eligibility
                    may change between requests.
                </p>
            </section>
        </section>
    )
}

/* =========================================================
   11. PUBLIC COMPONENT
========================================================= */

export default function NewsletterExport({
    enabled = true,
    canExport = false,
}) {
    if (!enabled) {
        return null
    }

    if (canExport !== true) {
        return <ExportAccessDenied />
    }

    return <ExportWorkspace />
}
