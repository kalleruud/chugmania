import { afterAll, expect, test } from 'bun:test'
import { createServer } from 'vite'
import { setupHttp } from './http'

const vite = await createServer({ server: { middlewareMode: true, ws: false } })
const request = setupHttp(vite)
afterAll(() => vite.close())

test('development previews and transformed modules share the HTTP server', async () => {
  for (const [path, ...markers] of [
    ['/', '/@vite/client', 'property="og:title" content="Chugmania"'],
    ['/frontend/App.tsx', 'createRoot'],
    ['/frontend/app/Layout.tsx', 'compiler-runtime'],
  ]) {
    const response = await request(path)
    expect(response.status, path).toBe(200)
    const body = await response.text()
    for (const marker of markers) expect(body, path).toContain(marker)
  }
}, 60_000)
