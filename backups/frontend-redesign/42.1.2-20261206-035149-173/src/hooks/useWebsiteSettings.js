import { useContext } from 'react'

import {
    WebsiteSettingsContext,
} from '../context/WebsiteSettingsContext.js'

export default function useWebsiteSettings() {
    return useContext(WebsiteSettingsContext)
}
