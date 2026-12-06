import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { createAuthApp, googlePopupHeaders, readAuthConfig } from './server/auth.js'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'planner-google-login',
      configureServer(server) {
        const env = { ...loadEnv(mode, server.config.envDir, ''), ...process.env }
        // Mount only the authentication API so Vite handles all app and asset routes.
        const app = createAuthApp(readAuthConfig(env))
        server.middlewares.use((req, res, next) => {
          if (req.url === '/api/auth' || req.url?.startsWith('/api/auth/')) {
            return app(req, res, next)
          }
          next()
        })
      },
    },
  ],
  server: {
    port: 5173,
    strictPort: true,
    headers: googlePopupHeaders,
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/.planner-data/**'],
    },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    chunkSizeWarningLimit: 1000,
  },
}))
