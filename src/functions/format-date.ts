import type { SourceSpan } from '../ast/index.js'
import {
  ZslInvalidArgumentTypeError,
  ZslInvalidDateFormatError,
  ZslInvalidDateValueError,
  ZslInvalidTimeZoneError,
} from '../exception/index.js'
import type { EvaluatedArgument, EvaluateFunction } from './functions.js'
import { ianaTimeZoneNames } from './iana-time-zone-names.js'

const isoDateTimePattern =
  /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/u
// JavaScript Date가 표현하는 에포크 밀리초 절댓값의 상한이다.
const maxEpochMilliseconds = 8_640_000_000_000_000
interface DateParts {
  readonly year: string
  readonly month: string
  readonly day: string
  readonly hour: string
  readonly minute: string
  readonly second: string
  readonly fractionalSecond: string
}

type DateToken = (parts: DateParts) => string

const dateTokens = new Map<string, DateToken>([
  ['yyyy', ({ year }) => year],
  ['yy', ({ year }) => year.slice(-2)],
  ['M', ({ month }) => String(Number(month))],
  ['MM', ({ month }) => month],
  ['d', ({ day }) => String(Number(day))],
  ['dd', ({ day }) => day],
  ['H', ({ hour }) => String(Number(hour))],
  ['HH', ({ hour }) => hour],
  ['m', ({ minute }) => String(Number(minute))],
  ['mm', ({ minute }) => minute],
  ['s', ({ second }) => String(Number(second))],
  ['ss', ({ second }) => second],
  ['SSS', ({ fractionalSecond }) => fractionalSecond],
])
export const utcTimeZone = 'UTC'
const ianaTimeZones = new Map(
  ianaTimeZoneNames.map((name) => [name.toLowerCase(), name]),
)

export const formatDate: EvaluateFunction = (
  args,
  _context,
  _span,
  defaultTimeZone = utcTimeZone,
) => {
  const [value, pattern, timeZone] = args
  const instant = readInstant(value)
  const fragments = readPattern(readString(pattern), pattern.span)
  const formatter =
    args.length === 2
      ? createFormatter(defaultTimeZone)
      : readFormatter(timeZone)
  const { era, year, month, day, hour, minute, second, fractionalSecond } =
    Object.fromEntries(
      formatter.formatToParts(instant).map(({ type, value }) => [type, value]),
    )
  const numericYear = era === 'BC' ? 1 - Number(year) : Number(year)
  const yearDigits = String(Math.abs(numericYear)).padStart(4, '0')
  const parts: DateParts = {
    year: numericYear < 0 ? `-${yearDigits}` : yearDigits,
    month,
    day,
    hour,
    minute,
    second,
    fractionalSecond,
  }

  return fragments
    .map((fragment) =>
      typeof fragment === 'string' ? fragment : fragment(parts),
    )
    .join('')
}

function readPattern(format: string, span: SourceSpan): (string | DateToken)[] {
  const fragments: (string | DateToken)[] = []
  let quoted = false
  let hasToken = false

  for (const [text, letter] of format.matchAll(
    /([A-Za-z])\1*|''|'|[^A-Za-z']+/gu,
  )) {
    if (text === "'") {
      quoted = !quoted
    } else if (text === "''") {
      fragments.push("'")
    } else if (quoted || letter === undefined) {
      fragments.push(text)
    } else {
      const token = dateTokens.get(text)
      if (token === undefined) {
        throw new ZslInvalidDateFormatError(span)
      }
      fragments.push(token)
      hasToken = true
    }
  }
  if (quoted || !hasToken) {
    throw new ZslInvalidDateFormatError(span)
  }
  return fragments
}

function readInstant({ value, span }: EvaluatedArgument): number {
  if (typeof value === 'string') {
    const instant = parseInstant(value)
    if (instant === undefined) {
      throw new ZslInvalidDateValueError(span)
    }
    return instant
  }
  if (typeof value !== 'number' && typeof value !== 'bigint') {
    throw new ZslInvalidArgumentTypeError(
      { functionName: 'FORMAT_DATE', expectedType: 'string | number' },
      span,
    )
  }
  if (value < -maxEpochMilliseconds || value > maxEpochMilliseconds) {
    throw new ZslInvalidDateValueError(span)
  }
  return Number(value)
}

function readString(arg: EvaluatedArgument): string {
  if (typeof arg.value !== 'string') {
    throw new ZslInvalidArgumentTypeError(
      { functionName: 'FORMAT_DATE', expectedType: 'string' },
      arg.span,
    )
  }
  return arg.value
}

export function parseInstant(value: string): number | undefined {
  const match = isoDateTimePattern.exec(value)
  if (match === null) {
    return undefined
  }
  const [, localTime, fraction = '', offset] = match
  const localWithMillis = `${localTime}.${fraction.padEnd(3, '0')}`
  const utcTime = `${localWithMillis}Z`
  const date = new Date(utcTime)

  // UTC에서 왕복 변환해 Date가 다음 날짜로 보정한 입력을 거부한다.
  if (Number.isNaN(date.getTime()) || date.toISOString() !== utcTime) {
    return undefined
  }
  return offset === 'Z'
    ? date.getTime()
    : Date.parse(`${localWithMillis}${offset}`)
}

export function normalizeTimeZoneOption(name: unknown): string | undefined {
  if (name === undefined) {
    return undefined
  }
  const result = getTimeZoneFormatter(name)
  if (result === undefined) {
    throw new RangeError(
      'timeZone 옵션에는 UTC 또는 실행 환경이 지원하는 IANA 시간대 이름을 지정해야 합니다.',
    )
  }
  return result.timeZone
}

function readFormatter(arg: EvaluatedArgument): Intl.DateTimeFormat {
  const result = getTimeZoneFormatter(readString(arg))
  if (result === undefined) {
    throw new ZslInvalidTimeZoneError(arg.span)
  }
  return result.formatter
}

function getTimeZoneFormatter(
  name: unknown,
): { timeZone: string; formatter: Intl.DateTimeFormat } | undefined {
  const timeZone =
    typeof name === 'string' && /^[A-Za-z0-9_+./-]+$/u.test(name)
      ? ianaTimeZones.get(name.toLowerCase())
      : undefined
  if (timeZone === undefined) {
    return undefined
  }
  try {
    return { timeZone, formatter: createFormatter(timeZone) }
  } catch (error) {
    if (error instanceof RangeError) {
      return undefined
    }
    throw error
  }
}

function createFormatter(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    era: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
    hourCycle: 'h23',
  })
}
