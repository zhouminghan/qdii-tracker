import path from 'node:path'
import preact from '@preact/preset-vite'
import { defineConfig } from 'vitest/config'

const projectRoot = import.meta.dirname

export default defineConfig({
  root: 'frontend',
  base: './',
  plugins: [preact()],
  resolve: {
    alias: {
      '@': path.resolve(projectRoot, 'frontend/src'),
      react: 'preact/compat',
      'react-dom': 'preact/compat',
    },
  },
  build: {
    outDir: path.resolve(projectRoot, '.preact-dist'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
      input: path.resolve(projectRoot, 'frontend/index-preact.html'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 8766,
  },
})
