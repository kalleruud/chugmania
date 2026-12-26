const MIN_LINE_PERCENT = 90
const report = Bun.file('coverage/lcov.info')

if (await report.exists()) await report.delete()

const { exitCode } = Bun.spawnSync(
  [
    process.execPath,
    'run',
    'test',
    '--coverage',
    '--coverage-reporter=text',
    '--coverage-reporter=lcov',
    '--coverage-dir=coverage',
  ],
  { stdout: 'inherit', stderr: 'inherit' }
)

if (exitCode !== 0) process.exit(exitCode ?? 1)

const lcov = await report.text()
const sum = key =>
  [...lcov.matchAll(new RegExp(`^${key}:(\\d+)$`, 'gm'))].reduce(
    (total, [, count]) => total + Number(count),
    0
  )

const covered = sum('LH')
const lines = sum('LF')
const percent = (100 * covered) / lines
const summary = `${percent.toFixed(2)}% of lines (${covered}/${lines}), minimum ${MIN_LINE_PERCENT}%`

if (!(percent >= MIN_LINE_PERCENT)) {
  console.error(`\nCoverage is too low: ${summary}`)
  process.exit(1)
}

console.log(`\nCoverage passed: ${summary}`)
