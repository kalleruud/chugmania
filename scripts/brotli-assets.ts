import path from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress } from 'node:zlib'
import type { Plugin } from 'vite'

const compress = promisify(brotliCompress)

export function brotliAssets(): Plugin {
  return {
    name: 'brotli-assets',
    apply: 'build',
    async writeBundle({ dir }, bundle) {
      if (!dir) return
      for (const fileName of Object.keys(bundle)) {
        if (!/\.(js|css)$/.test(fileName)) continue
        const file = path.join(dir, fileName)
        await Bun.write(
          `${file}.br`,
          await compress(await Bun.file(file).bytes())
        )
      }
    },
  }
}
