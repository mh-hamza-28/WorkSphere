import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  if (command === 'build' && mode === 'production') {
    if (!env.VITE_API_URL) {
      throw new Error('Set VITE_API_URL to the deployed HTTPS backend API URL before a production build.')
    }

    let apiUrl
    try {
      apiUrl = new URL(env.VITE_API_URL)
    } catch {
      throw new Error('VITE_API_URL must be an absolute HTTPS URL.')
    }

    if (apiUrl.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(apiUrl.hostname)) {
      throw new Error('VITE_API_URL must use HTTPS and cannot point to localhost.')
    }

    if (env.VITE_SOCKET_URL) {
      let socketUrl
      try {
        socketUrl = new URL(env.VITE_SOCKET_URL)
      } catch {
        throw new Error('VITE_SOCKET_URL must be an absolute HTTPS URL.')
      }

      if (socketUrl.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(socketUrl.hostname)) {
        throw new Error('VITE_SOCKET_URL must use HTTPS and cannot point to localhost.')
      }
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
        }
      }
    }
  }
})
