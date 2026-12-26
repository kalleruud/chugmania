import { afterEach, beforeAll, mock, spyOn } from 'bun:test'

export type Routes = Record<string, () => Response | Promise<Response>>
export const json = (body: unknown) => () => Response.json(body)

let routes: Routes = {}
const download = mock((url: string) => {
  const route = Object.entries(routes).find(([prefix]) =>
    url.startsWith(prefix)
  )
  return route ? route[1]() : new Response(null, { status: 404 })
})
beforeAll(() => {
  spyOn(globalThis, 'fetch').mockImplementation(((
    input: string | URL | Request
  ) =>
    Promise.resolve(
      download(input instanceof Request ? input.url : String(input))
    )) as typeof fetch)
})
export function serve(responses: Routes) {
  routes = responses
  return download
}

afterEach(() => {
  routes = {}
})
