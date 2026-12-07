import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import catalogoPersonajes from './plugins/catalogoPersonajes'

// https://vitejs.dev/config/
export default defineConfig({
  // catalogoPersonajes: public/characters.xlsm convertido a JSON al compilar.
  plugins: [react(), catalogoPersonajes()],
  build: {
    outDir: 'build'
  },
  server: {
    port: 5174,
  },
})
