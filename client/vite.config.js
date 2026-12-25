import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const { VITE_API_BASE: apiBase } = loadEnv(mode, '.', 'VITE_')
  if (mode === 'production' && !apiBase?.trim()) {
    throw new Error(
      'VITE_API_BASE must be set to the deployed API origin for production builds'
    )
  }

  return {
    plugins: [react()],
  }
})
