import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173, // keep it consistent with CORS
    proxy: {
      '/api': {
        target: 'http://localhost:3000', // or your SAM local API endpoint
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
