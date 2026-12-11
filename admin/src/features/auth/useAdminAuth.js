import { useContext } from 'react'

import { AuthContext } from './AuthContext.js'

export function useAdminAuth() {
    const context = useContext(AuthContext)

    if (context === null) {
        throw new Error(
            'useAdminAuth must be used within an AuthProvider.',
        )
    }

    return context
}

export default useAdminAuth
