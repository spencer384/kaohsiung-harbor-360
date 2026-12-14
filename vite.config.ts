import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  base: './',
  plugins: [],
  build: {
    target: 'es2020',
    outDir: 'dist',
    minify: 'terser',
    terserOptions: {
      compress: { drop_console: true, passes: 3 },
      mangle: { toplevel: true },
      format: { comments: false },
    },
  },
})
