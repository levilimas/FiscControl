import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// O cookie de sessão exige a mesma origem: em dev, o Vite repassa a API.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' } },
})
