import react from '@vitejs/plugin-react'

import {
  defineConfig,
  loadEnv,
} from 'vite'

export default defineConfig(({ mode }) => {
  const environment = loadEnv(
    mode,
    '.',
    ''
  )

  const proxyTarget = (
    environment.DEV_API_PROXY_TARGET || ''
  ).trim()

  let proxy

  if (proxyTarget) {
    const target = new URL(proxyTarget)

    if (
      !['http:', 'https:'].includes(
        target.protocol
      ) ||
      target.username ||
      target.password
    ) {
      throw new Error(
        'Invalid development API proxy target.'
      )
    }

    proxy = {
      '/api': {
        target: target.origin,

        changeOrigin: true,

        secure: true,
      },
    }
  }

  return {
    plugins: [
      react(),
    ],

    server: {
      host: 'localhost',

      port: 5173,

      strictPort: true,

      ...(proxy ? { proxy } : {}),
    },

    preview: {
      host: 'localhost',

      port: 4173,

      strictPort: true,
    },
  }
})