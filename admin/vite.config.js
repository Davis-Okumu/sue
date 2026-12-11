import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '')

    const target =
        env.SUE_BACKEND_PROXY_TARGET ||
        'http://localhost:5000'

    const port = Number(env.SUE_ADMIN_PORT || 5174)

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('Invalid administration development port.')
    }

    const targetUrl = new URL(target)

    if (!['http:', 'https:'].includes(targetUrl.protocol)) {
        throw new Error('Invalid backend proxy protocol.')
    }

    return {
        plugins: [react()],

        server: {
            host: 'localhost',
            port,
            strictPort: true,

            proxy: {
                '/api': {
                    target,
                    changeOrigin: true,
                },
            },
        },

        preview: {
            host: 'localhost',
            port: 4174,
            strictPort: true,
        },
    }
})
