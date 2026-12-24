import express from 'express'
import { readdirSync } from 'node:fs'
import path from 'node:path'

export function createStaticRouter(root: string) {
  const compressed = new Set(
    readdirSync(path.join(root, 'assets'))
      .filter(name => name.endsWith('.br'))
      .map(name => `/assets/${name}`)
  )

  const router = express.Router()
  router.use((req, res, next) => {
    const brotliPath = `${req.path}.br`
    const isRead = req.method === 'GET' || req.method === 'HEAD'
    if (isRead && compressed.has(brotliPath)) {
      res.vary('Accept-Encoding')
      if (req.acceptsEncodings('br')) {
        res.type(path.extname(req.path)).set('Content-Encoding', 'br')
        req.url = brotliPath
      }
    }
    next()
  })
  router.use(express.static(root, { index: false }))
  return router
}
