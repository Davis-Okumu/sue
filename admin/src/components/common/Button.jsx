import { LoaderCircle } from 'lucide-react'

import './Button.css'

const VARIANTS = new Set([
    'primary',
    'secondary',
    'outline',
    'danger',
    'ghost',
])

const SIZES = new Set(['sm', 'md', 'lg'])

export default function Button({
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    icon: Icon,
    type = 'button',
    className = '',
    ...props
}) {
    const safeVariant = VARIANTS.has(variant)
        ? variant
        : 'primary'

    const safeSize = SIZES.has(size)
        ? size
        : 'md'

    return (
        <button
            {...props}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading}
            className={[
                'sue-button',
                `sue-button-${safeVariant}`,
                `sue-button-${safeSize}`,
                className,
            ].filter(Boolean).join(' ')}
        >
            {loading ? (
                <LoaderCircle
                    size={17}
                    className="sue-button-spinner"
                    aria-hidden="true"
                />
            ) : Icon ? (
                <Icon size={17} aria-hidden="true" />
            ) : null}

            {children}
        </button>
    )
}
