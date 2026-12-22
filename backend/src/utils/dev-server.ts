import { isRecord } from '@common/utils/utils'
import { once } from 'node:events'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'

type DevServer = { port: number; pid: number }

const PRODUCTION_PORT = 6996
const MAX_ATTEMPTS = 100
export const DEV_SERVER_FILE = '.dev-server.local'

export function getSecret(): string {
  if (process.env.SECRET) return process.env.SECRET
  if (process.env.NODE_ENV === 'production')
    throw new Error("Missing environment variable 'SECRET'")
  return 'dev'
}

function isDevServer(data: unknown): data is DevServer {
  return (
    isRecord(data) && Number.isInteger(data.port) && Number.isInteger(data.pid)
  )
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export function readDevServer(file = DEV_SERVER_FILE): DevServer | null {
  if (!existsSync(file)) return null
  try {
    const data: unknown = JSON.parse(readFileSync(file, 'utf8'))
    return isDevServer(data) && isProcessRunning(data.pid) ? data : null
  } catch {
    return null
  }
}

export function getStartPort(
  configuredPort = PRODUCTION_PORT,
  file = DEV_SERVER_FILE
): number {
  if (process.env.NODE_ENV === 'production') return configuredPort

  const running = readDevServer(file)
  if (!running) return configuredPort
  // A watch reload keeps its process ID, so it gets its previous port back.
  if (running.pid === process.pid) return running.port
  throw new Error(
    `This checkout already runs at http://localhost:${running.port}/ (process ${running.pid}). If that is wrong, delete ${file}.`
  )
}

async function listenOn(server: Server, port: number): Promise<void> {
  const listening = once(server, 'listening')
  server.listen(port)
  await listening
}

function isPortInUse(error: unknown): boolean {
  return isRecord(error) && error.code === 'EADDRINUSE'
}

export async function listen(
  server: Server,
  startPort: number,
  file = DEV_SERVER_FILE
): Promise<number> {
  if (process.env.NODE_ENV === 'production') {
    await listenOn(server, startPort)
    return startPort
  }

  let port = startPort
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++, port++) {
    if (port === PRODUCTION_PORT) port++
    try {
      await listenOn(server, port)
      const running: DevServer = { port, pid: process.pid }
      writeFileSync(file, JSON.stringify(running))
      return port
    } catch (error) {
      if (!isPortInUse(error)) throw error
      console.log(`Port ${port} is in use, trying the next one`)
    }
  }
  throw new Error(`No free port in ${MAX_ATTEMPTS} attempts from ${startPort}`)
}
