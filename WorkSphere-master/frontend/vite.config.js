import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const isLocalHost = (hostname) =>
  ['localhost', '127.0.0.1', '::1'].includes(hostname)

const requireProductionUrl = (value, name) => {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} must be an absolute HTTPS URL.`)
  }

  if (url.protocol !== 'https:' || isLocalHost(url.hostname)) {
    throw new Error(`${name} must use HTTPS and cannot point to localhost.`)
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  if (mode === 'production') {
    if (!env.VITE_API_URL) {
      throw new Error('Set VITE_API_URL to the deployed HTTPS backend API URL before a production build.')
    }

    requireProductionUrl(env.VITE_API_URL, 'VITE_API_URL')
    if (env.VITE_SOCKET_URL) {
      requireProductionUrl(env.VITE_SOCKET_URL, 'VITE_SOCKET_URL')
    }
  }

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: process.env.VITE_API_URL || 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
  }
})
