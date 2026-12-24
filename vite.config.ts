import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'
import { achievementIcons } from './scripts/achievement-icons.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    achievementIcons(),
    babel({ plugins: ['babel-plugin-react-compiler'] }),
    tailwindcss(),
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
            {
              name: 'react-flow',
              test: /node_modules\/(@xyflow|d3-[a-z]+|zustand|classcat)\//,
            },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
})
