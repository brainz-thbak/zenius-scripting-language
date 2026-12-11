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
const dateTokens: Record<string, Intl.DateTimeFormatPartTypes> = {
  yyyy: 'year',
  MM: 'month',
  dd: 'day',
  HH: 'hour',
  mm: 'minute',
  ss: 'second',
  SSS: 'fractionalSecond',
}
const dateTokenPattern = new RegExp(Object.keys(dateTokens).join('|'), 'gu')
const ianaTimeZones = new Map(
  ianaTimeZoneNames.map((name) => [name.toLowerCase(), name]),
)

export const formatDate: EvaluateFunction = (args) => {
  const [value, pattern, timeZone] = args
  const instant = readInstant(value)
  const format = readString(pattern)
  const separators = format.replace(dateTokenPattern, '')
  if (separators === format || !/^[ /:.-]*$/u.test(separators)) {
    throw new ZslInvalidDateFormatError(pattern.span)
  }

  const formatter = createFormatter(timeZone)
  const parts = Object.fromEntries(
    formatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  )
  const year = parts.era === 'BC' ? 1 - Number(parts.year) : Number(parts.year)
  const yearDigits = String(Math.abs(year)).padStart(4, '0')
  parts.year = year < 0 ? `-${yearDigits}` : yearDigits

  return format.replace(dateTokenPattern, (token) => parts[dateTokens[token]])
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

function createFormatter(arg: EvaluatedArgument): Intl.DateTimeFormat {
  const name = readString(arg)
  const timeZone = /^[A-Za-z0-9_+./-]+$/u.test(name)
    ? ianaTimeZones.get(name.toLowerCase())
    : undefined
  if (timeZone === undefined) {
    throw new ZslInvalidTimeZoneError(arg.span)
  }
  try {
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
  } catch (error) {
    if (error instanceof RangeError) {
      throw new ZslInvalidTimeZoneError(arg.span)
    }
    throw error
  }
}
