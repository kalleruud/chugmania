import { afterAll, beforeAll } from 'bun:test'
import express from 'express'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { ViteDevServer } from 'vite'
import { createCalendarRouter } from '../backend/src/endpoints/calendar'
import { createPreviewRouter } from '../backend/src/endpoints/preview'
import { createWebhookRouter } from '../backend/src/endpoints/webhook'

export function setupHttp(vite?: ViteDevServer) {
  const unmockedFetch = fetch
  const origin = new URL('https://chugmania.test')
  const app = express()
  app.use(
    createWebhookRouter(),
    createCalendarRouter(origin),
    createPreviewRouter(origin, async url => {
      const html = await Bun.file('index.html').text()
      return vite ? vite.transformIndexHtml(url, html) : html
    })
  )
  if (vite) app.use(vite.middlewares)
  const server = createServer(app)
  let base: string
  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert(address && typeof address !== 'string')
    base = `http://127.0.0.1:${address.port}`
  })

  afterAll(
    () =>
      new Promise<void>((resolve, reject) =>
        server.close(error => (error ? reject(error) : resolve()))
      )
  )

  return (path: string, init?: RequestInit) => unmockedFetch(base + path, init)
}

export function webhook(
  request: ReturnType<typeof setupHttp>,
  token: string | undefined,
  event: { type: string; eventId: string; sequence: number },
  body = JSON.stringify(event)
) {
  const headers = {
    'Content-Type': 'application/json',
    event_type: event.type,
    'event-id': event.eventId,
    'event-sequence': String(event.sequence),
  }
  return request('/api/webhook', {
    method: 'POST',
    headers: token ? { ...headers, Authorization: 'Bearer ' + token } : headers,
    body,
  })
}
