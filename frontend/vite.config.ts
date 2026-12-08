import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

const dir = typeof import.meta.dirname !== 'undefined' ? import.meta.dirname : path.resolve('.')
const buildTimestamp = Date.now()
const appVersion = '2.0.1'

function generateVersionJsonPlugin() {
  return {
    name: 'generate-version-json',
    apply: 'build' as const,
    generateBundle(this: any) {
      const versionData = {
        version: appVersion,
        buildTime: buildTimestamp,
        hash: Math.random().toString(36).substring(2, 10),
      }
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(versionData, null, 2),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), generateVersionJsonPlugin()],
  define: {
    __APP_BUILD_TIME__: JSON.stringify(buildTimestamp),
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  resolve: {
    alias: {
      '@': path.resolve(dir, './src'),
    },
  },
})