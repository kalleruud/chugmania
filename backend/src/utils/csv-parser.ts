import AuthManager from '../managers/auth.manager'

export default class CsvParser {
  private static readonly JAN_01_2000 = 946681200000
  private static readonly TEXT_KEYS = new Set([
    'name',
    'uid',
    'author',
    'authorUrl',
    'environment',
    'mapType',
  ])
  private static readonly DATE_KEYS = new Set([
    'createdAt',
    'updatedAt',
    'deletedAt',
    'date',
    'frozenAt',
    'occurredAt',
    'endedAt',
    'publishedAt',
  ])

  static async toObjects(csv: string) {
    const lines = CsvParser.parseLines(csv.trim())
    if (lines.length === 0) return []

    const headerLine = lines[0]
    const dataLines = lines.slice(1)

    return await Promise.all(
      dataLines.map(async values => {
        const entries = new Map()

        for (let i = 0; i < headerLine.length; i++) {
          const k = headerLine[i]?.trim()
          if (!k) continue
          const keyVal = await CsvParser.normalize(k, values[i])
          if (!keyVal) continue
          entries.set(keyVal.key, keyVal.value)
        }

        return Object.fromEntries(entries) as Record<string, unknown>
      })
    )
  }

  private static parseLines(csv: string): string[][] {
    const state = {
      lines: [] as string[][],
      currentLine: [] as string[],
      currentField: '',
      inQuotes: false,
      i: 0,
    }

    while (state.i < csv.length) {
      const char = csv[state.i]

      if (char === '"') {
        CsvParser.handleQuote(csv, state)
      } else if (char === ',' && !state.inQuotes) {
        CsvParser.handleFieldDelimiter(state)
      } else if ((char === '\n' || char === '\r') && !state.inQuotes) {
        CsvParser.handleLineDelimiter(csv, state)
      } else {
        state.currentField += char
        state.i++
      }
    }

    CsvParser.finalizeParsing(state)
    return state.lines
  }

  private static handleQuote(
    csv: string,
    state: {
      currentField: string
      inQuotes: boolean
      i: number
    }
  ): void {
    if (state.inQuotes && csv[state.i + 1] === '"') {
      state.currentField += '"'
      state.i += 2
    } else {
      state.inQuotes = !state.inQuotes
      state.i++
    }
  }

  private static handleFieldDelimiter(state: {
    currentLine: string[]
    currentField: string
    i: number
  }): void {
    state.currentLine.push(state.currentField)
    state.currentField = ''
    state.i++
  }

  private static handleLineDelimiter(
    csv: string,
    state: {
      lines: string[][]
      currentLine: string[]
      currentField: string
      i: number
    }
  ): void {
    if (state.currentField || state.currentLine.length > 0) {
      state.currentLine.push(state.currentField)
    }
    if (state.currentLine.length > 0) {
      state.lines.push(state.currentLine)
    }
    state.currentLine = []
    state.currentField = ''
    if (csv[state.i] === '\r' && csv[state.i + 1] === '\n') {
      state.i += 2
    } else {
      state.i++
    }
  }

  private static finalizeParsing(state: {
    lines: string[][]
    currentLine: string[]
    currentField: string
  }): void {
    if (state.currentField || state.currentLine.length > 0) {
      state.currentLine.push(state.currentField)
    }
    if (state.currentLine.length > 0) {
      state.lines.push(state.currentLine)
    }
  }

  private static async normalize(
    key: string,
    value: string | undefined
  ): Promise<{ key: string; value: unknown } | null> {
    const val = value?.trim()
    if (!val) return null

    if (CsvParser.TEXT_KEYS.has(key)) return { key, value: val }

    if (
      (key === 'tieBreaker' || key === 'isLaps') &&
      (val === 'true' || val === 'false')
    ) {
      return { key, value: val === 'true' }
    }

    if (key === 'tracks') {
      const parsed: unknown = JSON.parse(val)
      return { key, value: parsed }
    }

    if (key === 'password') {
      return { key: 'passwordHash', value: await AuthManager.hash(val) }
    }

    if (
      CsvParser.DATE_KEYS.has(key) ||
      (Number.isInteger(val) && Number.parseInt(val) >= CsvParser.JAN_01_2000)
    ) {
      return {
        key,
        value: new Date(Number.isFinite(Number(val)) ? Number(val) : val),
      }
    }

    if (Number.isInteger(+val)) {
      return { key, value: Number.parseFloat(val) }
    }

    return { key, value: val }
  }

  public static toCsv(objects: Record<string, unknown>[]): string | null {
    if (objects.length === 0) {
      console.warn('No objects to convert to CSV')
      return null
    }

    const headers = Object.keys(objects[0])
    const rows = objects.map(obj =>
      headers
        .map(header => {
          const value = obj[header]
          if (value === null || value === undefined) return ''
          if (value instanceof Date) return value.toISOString()
          const str = (() => {
            if (typeof value === 'string') return value
            if (typeof value === 'number' || typeof value === 'boolean')
              return String(value)
            return JSON.stringify(value)
          })()
          if (str.includes(',') || str.includes('\n') || str.includes('"'))
            return `"${str.replaceAll('"', '""')}"`
          return str
        })
        .join(',')
    )

    return [headers.join(','), ...rows].join('\n')
  }
}
