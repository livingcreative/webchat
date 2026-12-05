import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const server = 'localhost:3000'

export default defineConfig({
  plugins: [vue()],
  server: {
    // Lets the dev server read the message types shared with the server.
    fs: { allow: ['.', '../webchatserver/shared'] },
    proxy: {
      '/chat': `http://${server}`,
      '/ws': { target: `ws://${server}`, ws: true }
    }
  },
  build: {
    // The chat server serves the built client from its public folder.
    outDir: '../webchatserver/public',
    emptyOutDir: true
  }
})
