import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Publicação em https://walmenteo.github.io/Mega-escala/
  base: '/Mega-escala/',
  plugins: [react()],
})
