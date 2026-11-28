import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'

export async function startAuditServer(port) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const outDir = fileURLToPath(new URL('../node_modules/.cache/kurio-audit/build-' + port + '/', import.meta.url))
  process.env.VITE_ENABLE_MOCKS = 'true'

  const config = { root, build: { outDir, emptyOutDir: true } }
  await build(config)
  return preview({ ...config, preview: { host: '127.0.0.1', port, strictPort: true } })
}

if (process.argv[2] === 'serve') {
  const server = await startAuditServer(4196)
  server.printUrls()
}
