import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    WebsiteSettingsContext,
} from './WebsiteSettingsContext.js'

import {
    getWebsiteSettings,
} from '../services/settings.service.js'

const REFRESH_INTERVAL = 5 * 60 * 1000

function applyBranding(configuration) {
    const root = document.documentElement

    const previous = new Map()

    const colors = {
        '--color-primary':
            configuration?.branding?.primaryColor,

        '--color-accent':
            configuration?.branding?.accentColor,
    }

    for (const [property, value] of Object.entries(colors)) {
        if (!value) continue

        previous.set(property, {
            value: root.style.getPropertyValue(property),
            priority: root.style.getPropertyPriority(property),
        })

        root.style.setProperty(property, value)
    }

    let favicon = null

    if (configuration?.branding?.faviconUrl) {
        favicon = document.createElement('link')

        favicon.rel = 'icon'
        favicon.href = configuration.branding.faviconUrl

        favicon.dataset.sueWebsiteSettings = 'true'

        document.head.appendChild(favicon)
    }

    let description = null

    const existingDescription = document.querySelector(
        'meta[name="description"]',
    )

    if (
        configuration?.general?.websiteDescription &&
        !existingDescription
    ) {
        description = document.createElement('meta')

        description.name = 'description'

        description.content =
            configuration.general.websiteDescription

        description.dataset.sueWebsiteSettings = 'true'

        document.head.appendChild(description)
    }

    return () => {
        for (const [property, original] of previous) {
            if (original.value) {
                root.style.setProperty(
                    property,
                    original.value,
                    original.priority,
                )
            } else {
                root.style.removeProperty(property)
            }
        }

        favicon?.remove()
        description?.remove()
    }
}

export default function WebsiteSettingsProvider({
    children,
}) {
    const [configuration, setConfiguration] = useState(null)
    const [status, setStatus] = useState('loading')

    const active = useRef(false)
    const controllerRef = useRef(null)
    const lastSuccess = useRef(0)

    const refresh = useCallback(async () => {
        if (!active.current) return

        controllerRef.current?.abort()

        const controller = new AbortController()

        controllerRef.current = controller

        try {
            const result = await getWebsiteSettings(
                controller.signal,
            )

            if (
                !active.current ||
                controller.signal.aborted
            ) {
                return
            }

            setConfiguration(result)
            setStatus(result ? 'ready' : 'default')

            lastSuccess.current = Date.now()
        } catch {
            if (
                active.current &&
                !controller.signal.aborted
            ) {
                // Retain the last valid configuration.
                // On first-load failure, existing defaults remain.
                setStatus('unavailable')
            }
        } finally {
            if (controllerRef.current === controller) {
                controllerRef.current = null
            }
        }
    }, [])

    useEffect(() => {
        active.current = true

        void refresh()

        function refreshWhenVisible() {
            if (
                document.visibilityState === 'visible' &&
                !controllerRef.current &&
                Date.now() - lastSuccess.current >=
                    REFRESH_INTERVAL
            ) {
                void refresh()
            }
        }

        const timer = window.setInterval(
            refreshWhenVisible,
            REFRESH_INTERVAL,
        )

        document.addEventListener(
            'visibilitychange',
            refreshWhenVisible,
        )

        return () => {
            active.current = false

            controllerRef.current?.abort()

            window.clearInterval(timer)

            document.removeEventListener(
                'visibilitychange',
                refreshWhenVisible,
            )
        }
    }, [refresh])

    useEffect(
        () => applyBranding(configuration),
        [configuration],
    )

    const value = useMemo(
        () => ({
            configuration,
            status,
            refresh,
        }),
        [configuration, status, refresh],
    )

    return (
        <WebsiteSettingsContext.Provider value={value}>
            {children}
        </WebsiteSettingsContext.Provider>
    )
}
