import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const { API_TARGET = 'http://127.0.0.1:4000' } = loadEnv(mode, process.cwd(), 'API_')
  if (mode === 'cloud') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    if (
      !/^https:\/\/[a-z0-9-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(env.VITE_API_URL) ||
      !/^https:\/\/[a-z0-9-]+\.auth\.[a-z0-9-]+\.amazoncognito\.com$/.test(env.VITE_AUTH_URL) ||
      !/^[a-z0-9]{5,128}$/.test(env.VITE_CLIENT_ID || '')
    ) {
      throw Error('Missing or invalid cloud configuration. Use the WarmConnect stack outputs.')
    }
  }
  return {
    plugins: [
      react(),
      tailwindcss(),
      // The cloud-only policy references the selected API and Cognito URLs.
      // Local mode uses the same-origin development proxy and Vite hot reload.
      mode !== 'cloud' && {
        name: 'local-html',
        transformIndexHtml: {
          order: 'pre',
          handler: (html) => html.replace(/    <meta http-equiv="Content-Security-Policy"[^>]*>\n?/, ''),
        },
      },
    ],
    server: {
      host: '127.0.0.1',
      strictPort: true,
      proxy: { '/api': API_TARGET },
    },
  }
})
