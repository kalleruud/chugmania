import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'
import { achievementIcons } from './scripts/achievement-icons.ts'
import { brotliAssets } from './scripts/brotli-assets.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    achievementIcons(),
    babel({ plugins: ['babel-plugin-react-compiler'] }),
    tailwindcss(),
    brotliAssets(),
  ],
  optimizeDeps: {
    include: ['react/compiler-runtime'],
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './frontend'),
      '@common': path.resolve(import.meta.dirname, './common'),
    },
  },
  build: {
    rolldownOptions: {
      checks: { bundlerTimings: false },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules\/(react|react-dom|scheduler)\//,
            },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
})
