import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import catalogoPersonajes from './plugins/catalogoPersonajes'
import catalogoKw from './plugins/catalogoKw'

// https://vitejs.dev/config/
export default defineConfig({
  // catalogoPersonajes: public/characters.xlsm convertido a JSON al compilar.
  // catalogoKw: lo mismo con public/KW_characters.xlsx (Kingdom Wars).
  plugins: [react(), catalogoPersonajes(), catalogoKw()],
  build: {
    outDir: 'build'
  },
  server: {
    port: 5174,
  },
})
