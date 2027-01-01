import { tryCatchAsync } from '@common/utils/try-catch'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

const DESIGN_FILE = path.resolve('design/chugmania.fig')
const FONT_DIR = path.resolve('public/fonts')
const TOOLS_DIR = path.join(tmpdir(), 'chugmania-openpencil')
const CLI = '@open-pencil/cli'
const FONT_CONVERTER = 'wawoff2@2.0.1'
const COMPONENT_PAGES = ['Components', 'Page components']
const PARALLEL_RENDERS = 4
const MAX_REPAIRS = 3

type Screen = { id: string; page: string; name: string }
type Size = 'phone' | 'desktop'
type Shot = { route: string; size: Size; file: string }
type Properties = Record<string, string | boolean>
type Layer = {
  name: string
  text?: string
  size: string
  properties?: Properties
}
type Layers = Record<string, Layer>
type LintReport = {
  errorCount: number
  warningCount: number
  messages: {
    severity: string
    ruleId: string
    nodePath: string[]
    nodeId: string
    message: string
  }[]
}

const LOAD = `
await figma.loadAllPagesAsync()
const pages = figma.root.children
const fonts = new Map()
for (const page of pages)
  for (const node of page.findAll(node => node.type === 'TEXT'))
    if (typeof node.fontName !== 'symbol')
      fonts.set(JSON.stringify(node.fontName), node.fontName)
for (const font of fonts.values()) await figma.loadFontAsync(font).catch(() => {})
`

const READ_LAYERS = `
function readLayers() {
const layers = {}
for (const page of pages)
  for (const node of page.findAll(() => true)) {
    layers[node.id] = {
      name: page.name + ' / ' + node.name,
      size: Math.round(node.width) + 'x' + Math.round(node.height),
    }
    if (node.type === 'TEXT') layers[node.id].text = node.characters
    if (node.type === 'INSTANCE')
      layers[node.id].properties = Object.fromEntries(
        Object.entries(node.componentProperties).map(([key, property]) => [
          key.split('#')[0],
          property.value,
        ])
      )
  }
return layers
}
`

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: '.screenshots/design' },
  },
})

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

async function latestPreview() {
  const { data } = await tryCatchAsync(
    fetch(`https://registry.npmjs.org/-/package/${CLI}/dist-tags`, {
      signal: AbortSignal.timeout(10_000),
    })
  )
  if (data?.ok) return ((await data.json()) as { nightly: string }).nightly
  const installed = existsSync(TOOLS_DIR)
    ? readdirSync(TOOLS_DIR).filter(version =>
        existsSync(path.join(TOOLS_DIR, version, 'fonts'))
      )
    : []
  const newest = installed.sort(Bun.semver.order).at(-1)
  if (!newest) fail('Could not look up the latest OpenPencil preview.')
  console.error('Could not look up the latest OpenPencil preview.')
  return newest
}

async function installTools() {
  const version = await latestPreview()
  const dir = path.join(TOOLS_DIR, version)
  const fonts = path.join(dir, 'fonts')
  console.error(`Using OpenPencil ${version}`)
  if (existsSync(fonts)) return dir
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'package.json'), '{"private":true}\n')
  await Bun.$`bun add --exact ${CLI}@${version} ${FONT_CONVERTER}`
    .cwd(dir)
    .quiet()
  const converted = mkdtempSync(path.join(dir, 'fonts-'))
  const woff2 = [...new Bun.Glob('**/*.woff2').scanSync(FONT_DIR)].filter(
    file => !file.includes('latin-ext')
  )
  const bin = path.join(dir, 'node_modules/wawoff2/bin')
  await Promise.all(
    woff2.map(
      file =>
        Bun.$`node ${bin}/woff2_decompress.js ${path.join(FONT_DIR, file)} ${path.join(converted, `${path.basename(file, '.woff2')}.ttf`)}`
    )
  )
  await Bun.$`mv ${converted} ${fonts}`
  return dir
}

async function invokeOpenPencil(args: string[], input = '') {
  const child = Bun.spawn(
    [path.join(toolsDir, 'node_modules/.bin/openpencil'), ...args],
    {
      stdin: new Blob([input]),
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        ...process.env,
        OPENPENCIL_FONT_DIRS: path.join(toolsDir, 'fonts'),
      },
    }
  )
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  return { stdout, stderr, code }
}

async function openpencil(args: string[], input = '') {
  const { stdout, stderr, code } = await invokeOpenPencil(args, input)
  if (code !== 0) fail(`openpencil ${args[0]} failed: ${stderr || stdout}`)
  return stdout
}

async function lint() {
  const { stdout, stderr, code } = await invokeOpenPencil([
    'lint',
    DESIGN_FILE,
    '--preset=strict',
    '--json',
  ])
  if (!stdout.trim()) fail(stderr || 'OpenPencil returned no lint report.')
  const { messages, errorCount, warningCount }: LintReport = JSON.parse(stdout)
  for (const { severity, ruleId, nodePath, nodeId, message } of messages)
    console.log(
      `${severity} ${ruleId} ${nodePath.join(' / ')} (${nodeId}): ${message}`
    )
  if (errorCount !== 0 || warningCount !== 0)
    fail(
      `design/chugmania.fig has ${errorCount} errors and ${warningCount} warnings.`
    )
  if (code !== 0) fail(stderr || `OpenPencil lint exited with code ${code}.`)
  console.log('design/chugmania.fig passed strict lint.')
}

async function run<T>(file: string, script: string, output?: string) {
  const args = ['eval', file, '--stdin', '--json']
  const result = await openpencil(
    output ? [...args, '--output', output] : args,
    LOAD + script
  )
  return JSON.parse(result) as T
}

function readScreens() {
  return run<Screen[]>(
    DESIGN_FILE,
    `return pages
      .filter(page => !${JSON.stringify(COMPONENT_PAGES)}.includes(page.name))
      .flatMap(page =>
        page.children.map(({ id, name }) => ({ id, page: page.name, name }))
      )`
  )
}

function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
}

async function render(names: string[], outDir: string) {
  const screens = (await readScreens()).filter(({ id, name }) =>
    names.some(
      text => id === text || name.toLowerCase().includes(text.toLowerCase())
    )
  )
  if (screens.length === 0)
    fail('No screen matches. Run `bun run design list` to see the names.')
  mkdirSync(outDir, { recursive: true })
  const manifestFile = path.join(outDir, 'shots.json')
  rmSync(manifestFile, { force: true })
  const shots = screens.map(({ name }, index): Shot => {
    const size: Size = name.includes('(phone)') ? 'phone' : 'desktop'
    const route = name.replace(/ \((phone|desktop)\)$/, '')
    return { route, size, file: `${index + 1}-${slug(route)}--${size}.png` }
  })
  const queue = [...screens.entries()]
  await Promise.all(
    Array.from({ length: PARALLEL_RENDERS }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [index, { id }] = next
        await openpencil([
          'export',
          DESIGN_FILE,
          '--node',
          id,
          '--output',
          path.join(outDir, shots[index].file),
        ])
      }
    })
  )
  writeFileSync(
    manifestFile,
    `${JSON.stringify({ anonymized: true, shots }, null, 2)}\n`
  )
  for (const { file } of shots) console.log(path.join(outDir, file))
}

const APPLY_DEFAULTS = `
for (const page of pages)
  for (const set of page.findAll(node =>
    node.type === 'COMPONENT_SET' ||
    (node.type === 'COMPONENT' && node.parent.type !== 'COMPONENT_SET')
  ))
    for (const text of set.findAll(node => node.type === 'TEXT')) {
      const key = text.componentPropertyReferences?.characters
      const value = set.componentPropertyDefinitions[key]?.defaultValue
      if (value !== undefined && text.characters !== value)
        text.characters = value
    }
`

const REPAIR = `
const saved = readLayers()
const lost = []
for (const [id, { text, properties = {} }] of Object.entries(expected)) {
  const changed = Object.entries(properties).filter(
    ([key, value]) => saved[id]?.properties?.[key] !== value
  )
  const node = figma.getNodeById(id)
  for (const [name, value] of node ? changed : []) {
    const key = Object.keys(node.componentProperties).find(
      key => key.split('#')[0] === name
    )
    if (key) node.setProperties({ [key]: value })
  }
  if (changed.length > 0 || (text !== undefined && saved[id]?.text !== text))
    lost.push(
      expected[id].name + ' (' + id + '): ' + JSON.stringify(
        changed.length > 0 ? Object.fromEntries(changed) : text
      ) + ' became ' + JSON.stringify(
        changed.length > 0 ? saved[id]?.properties : saved[id]?.text
      )
    )
}
return { saved, lost }
`

function report(before: Layers, after: Layers) {
  for (const [id, layer] of Object.entries(after)) {
    const old = before[id]
    if (!old) console.log(`added    ${layer.name} (${id})`)
    else if (old.text !== layer.text)
      console.log(`text     ${layer.name} (${id}): ${old.text} → ${layer.text}`)
    else if (old.size !== layer.size)
      console.log(`size     ${layer.name} (${id}): ${old.size} → ${layer.size}`)
  }
  for (const [id, layer] of Object.entries(before))
    if (!after[id]) console.log(`removed  ${layer.name} (${id})`)
}

async function edit(scriptFile: string) {
  const script = readFileSync(scriptFile, 'utf8')
  const original = readFileSync(DESIGN_FILE)
  const dir = mkdtempSync(path.join(tmpdir(), 'chugmania-design-'))
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }))
  const draft = (version: number) => path.join(dir, `${version}.fig`)
  const { before, expected } = await run<{ before: Layers; expected: Layers }>(
    DESIGN_FILE,
    `${READ_LAYERS}
    const before = readLayers()
    await (async () => {\n${script}\n})()
    ${APPLY_DEFAULTS}
    return { before, expected: readLayers() }`,
    draft(0)
  )
  let unrepaired: string[] = []
  for (let version = 0; version <= MAX_REPAIRS; version++) {
    const { saved, lost } = await run<{ saved: Layers; lost: string[] }>(
      draft(version),
      `${READ_LAYERS}\nconst expected = ${JSON.stringify(expected)}\n${REPAIR}`,
      draft(version + 1)
    )
    if (lost.length === 0) {
      if (!original.equals(readFileSync(DESIGN_FILE)))
        fail('The design file changed during the edit. Run the edit again.')
      copyFileSync(draft(version), DESIGN_FILE)
      return report(before, saved)
    }
    console.log(`OpenPencil lost ${lost.length} values when saving. Repairing.`)
    unrepaired = lost
  }
  fail(
    `Could not repair these values, so the design file was left unchanged:\n${unrepaired.join('\n')}`
  )
}

const [command, ...args] = positionals

if (!existsSync(DESIGN_FILE)) fail(`${DESIGN_FILE} does not exist.`)
const toolsDir = await installTools()

if (command === 'lint' && args.length === 0) await lint()
else if (command === 'list')
  for (const { id, page, name } of await readScreens())
    console.log(`${id}\t${page}\t${name}`)
else if (command === 'render' && args.length > 0)
  await render(args, path.resolve(values.out))
else if (command === 'edit' && args.length === 1) await edit(args[0])
else
  fail(
    'Usage: bun run design lint | list | render <screen>... [--out <dir>] | edit <script.js>'
  )
