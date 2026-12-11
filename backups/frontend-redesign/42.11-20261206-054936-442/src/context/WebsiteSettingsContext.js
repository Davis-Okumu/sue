import { createContext } from 'react'

export const DEFAULT_WEBSITE_SETTINGS = Object.freeze({
    configuration: null,
    status: 'default',
    refresh: async () => {},
})

export const WebsiteSettingsContext = createContext(
    DEFAULT_WEBSITE_SETTINGS,
)
