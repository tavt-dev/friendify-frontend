import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const gatewayProxy = {
  '/api': { target: 'http://localhost:8080', changeOrigin: true, ws: true, timeout: 60000 },
  '/identity': { target: 'http://localhost:8080', changeOrigin: true, timeout: 60000 },
};

export default defineConfig({
  plugins: [react()],
  define: {
    global: 'globalThis',
  },
  server: {
    port: 5173,
    open: false,
    proxy: gatewayProxy
  },
  preview: {
    port: 4173,
    proxy: gatewayProxy
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor': ['react', 'react-dom', 'react-router-dom'],
          'mui': ['@mui/material', '@mui/icons-material']
        }
      }
    }
  }
})
