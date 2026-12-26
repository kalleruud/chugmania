import { afterAll, expect, test } from 'bun:test'
import { createServer } from 'vite'
import { setupHttp } from './http'

const vite = await createServer({ server: { middlewareMode: true, ws: false } })
const request = setupHttp(vite.middlewares)
afterAll(() => vite.close())

test('Vite serves transformed app and layout modules over HTTP', async () => {
  for (const [path, marker] of [
    ['/frontend/App.tsx', 'createRoot'],
    ['/frontend/app/Layout.tsx', 'compiler-runtime'],
  ]) {
    const response = await request(path)
    expect(response.status, path).toBe(200)
    expect(await response.text(), path).toContain(marker)
  }
}, 60_000)
