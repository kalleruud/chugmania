import type { Plugin } from 'vite'
import { ACHIEVEMENT_TYPES } from '../common/models/achievement.ts'

export function achievementIcons(): Plugin {
  const files = ACHIEVEMENT_TYPES.map(type => `achievements/${type}.png`)

  function optimize(file: string) {
    return new Bun.Image(Bun.file(`design/assets/${file}`))
      .resize(128, 128)
      .png()
      .toBuffer()
  }

  return {
    name: 'achievement-icons',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const file = req.url?.slice(1).split('?')[0]
        if (!file || !files.includes(file)) return next()
        try {
          const icon = await optimize(file)
          res.setHeader('Content-Type', 'image/png')
          res.end(icon)
        } catch (error) {
          next(error)
        }
      })
    },
    async generateBundle() {
      for (const fileName of files) {
        this.emitFile({
          type: 'asset',
          fileName,
          source: await optimize(fileName),
        })
      }
    },
  }
}
