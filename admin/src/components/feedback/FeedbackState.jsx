import {
    LoaderCircle,
    AlertCircle,
    Inbox,
    RefreshCw,
} from 'lucide-react'

import Button from '../common/Button.jsx'

import './FeedbackState.css'

const CONFIG = Object.freeze({
    loading: {
        icon: LoaderCircle,
        title: 'Loading',
        description: 'Please wait while we retrieve your data.',
    },

    error: {
        icon: AlertCircle,
        title: 'Unable to load data',
        description: 'Something went wrong. Please try again.',
    },

    empty: {
        icon: Inbox,
        title: 'No results found',
        description: 'There are no records to display.',
    },
})

export default function FeedbackState({
    type = 'empty',
    title,
    description,
    onRetry,
    action,
    compact = false,
}) {
    const safeType = Object.hasOwn(CONFIG, type)
        ? type
        : 'empty'

    const config = CONFIG[safeType]
    const Icon = config.icon

    return (
        <div
            className={[
                'sue-feedback',
                `sue-feedback-${safeType}`,
                compact ? 'sue-feedback-compact' : '',
            ].filter(Boolean).join(' ')}
            role={safeType === 'error' ? 'alert' : 'status'}
        >
            <div className="sue-feedback-icon">
                <Icon
                    size={27}
                    aria-hidden="true"
                    className={
                        safeType === 'loading'
                            ? 'sue-feedback-spinner'
                            : ''
                    }
                />
            </div>

            <h2>{title ?? config.title}</h2>

            <p>{description ?? config.description}</p>

            {safeType === 'error' && onRetry && (
                <Button
                    variant="outline"
                    icon={RefreshCw}
                    onClick={onRetry}
                >
                    Try again
                </Button>
            )}

            {action}
        </div>
    )
}
