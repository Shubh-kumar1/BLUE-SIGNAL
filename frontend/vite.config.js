import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  worker: {format: 'es'},
  plugins: [react(), {
    name: 'offline-shell',
    apply: 'build',
    enforce: 'post',
    buildStart() {
      for (const ext of ['wasm', 'mjs']) {
        const name = 'ort-wasm-simd-threaded.jsep.' + ext
        const source = readFileSync(new URL('./node_modules/@huggingface/transformers/dist/' + name, import.meta.url))
        this.emitFile({type:'asset', fileName:'inference/' + name, source})
      }
      this.emitFile({ type: 'chunk', id: fileURLToPath(new URL('./shell-worker.js', import.meta.url)), fileName: 'sw.js' })
    },
    generateBundle(_, bundle) {
      const assets = ['/index.html', ...Object.keys(bundle)
        .filter(name => name !== "sw.js" && !name.includes("analysis.worker") && /\.(js|css)$/.test(name)).map(name => '/' + name)]
      const worker = bundle['sw.js']
      worker.code = worker.code.replace('"__SHELL_ASSETS__"', JSON.stringify(assets))
        .replace('__SHELL_VERSION__', String(Date.now()))
    }
  }],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  }
})
