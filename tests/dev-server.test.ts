import { afterEach, describe, expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  getSecret,
  getStartPort,
  listen,
  readDevServer,
} from '../backend/src/utils/dev-server'

const directory = mkdtempSync(path.join(tmpdir(), 'chugmania-dev-server-'))
const file = path.join(directory, 'record')
const servers: Server[] = []
const { NODE_ENV, SECRET } = process.env

function newServer() {
  const server = createServer()
  servers.push(server)
  return server
}

async function occupyPort() {
  const server = newServer()
  server.listen(0)
  await once(server, 'listening')
  return (server.address() as AddressInfo).port
}

function restore(name: string, value: string | undefined) {
  if (value === undefined) Reflect.deleteProperty(process.env, name)
  else process.env[name] = value
}

afterEach(() => {
  servers.splice(0).forEach(server => server.close())
  rmSync(file, { force: true })
  restore('NODE_ENV', NODE_ENV)
  restore('SECRET', SECRET)
})

describe('development server', () => {
  test('moves past an occupied port and records the actual one', async () => {
    const occupied = await occupyPort()
    const server = newServer()
    const port = await listen(server, occupied, file)

    expect(port).toBeGreaterThan(occupied)
    expect((server.address() as AddressInfo).port).toBe(port)
    expect(readDevServer(file)).toEqual({ port, pid: process.pid })
    expect(getStartPort(occupied, file)).toBe(port)
  })

  test('never uses the production port', async () => {
    expect(await listen(newServer(), 6996, file)).toBeGreaterThan(6996)
  })

  test('refuses a second server in the same checkout', () => {
    writeFileSync(file, JSON.stringify({ port: 7001, pid: process.ppid }))
    expect(() => getStartPort(7000, file)).toThrow('http://localhost:7001/')
  })

  test('ignores records that are broken or belong to an ended process', () => {
    const ended = Bun.spawnSync([process.execPath, '--version']).pid
    for (const record of [
      JSON.stringify({ port: 7001, pid: ended }),
      '{"port":',
      '{}',
    ]) {
      writeFileSync(file, record)
      expect(getStartPort(7000, file)).toBe(7000)
    }
  })

  test('uses a default secret only when none is set', () => {
    process.env.SECRET = 'configured'
    expect(getSecret()).toBe('configured')
    process.env.SECRET = ''
    expect(getSecret()).toBe('dev')
  })
})

describe('production server', () => {
  test('fails on an occupied port without writing a record', async () => {
    process.env.NODE_ENV = 'production'
    const occupied = await occupyPort()
    await assert.rejects(listen(newServer(), occupied, file), {
      code: 'EADDRINUSE',
    })
    expect(readDevServer(file)).toBeNull()
  })

  test('requires a secret', () => {
    process.env.NODE_ENV = 'production'
    process.env.SECRET = ''
    expect(() => getSecret()).toThrow("'SECRET'")
  })
})
