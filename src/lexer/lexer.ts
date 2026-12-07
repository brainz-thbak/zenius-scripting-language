import type {
  BinaryOperator,
  LiteralValue,
  NumericValue,
  SourceSpan,
} from '../ast/index.js'
import {
  ZslInvalidStringCharacterError,
  ZslMissingFractionDigitError,
  ZslNonFiniteNumberLiteralError,
  type ZslSyntaxError,
  ZslUnexpectedCharacterError,
  ZslUnsupportedEscapeError,
  ZslUnterminatedStringError,
} from '../exception/index.js'
import { isBinaryOperator, maxBinaryOperatorLength } from '../operators.js'
import {
  isStringQuote,
  scanQuotedString,
  type StringQuote,
} from './quoted-string.js'

export type Token = { readonly span: SourceSpan } & (
  | { readonly kind: 'literal'; readonly value: LiteralValue }
  | { readonly kind: 'identifier'; readonly name: string }
  | { readonly kind: 'operator'; readonly operator: BinaryOperator }
  | { readonly kind: 'question' }
  | { readonly kind: 'colon' }
  | { readonly kind: 'pathSeparator' }
  | { readonly kind: 'leftParen' }
  | { readonly kind: 'rightParen' }
  | { readonly kind: 'comma' }
  | { readonly kind: 'eof' }
)

export type TokenErrorCode = (
  | ZslInvalidStringCharacterError
  | ZslMissingFractionDigitError
  | ZslNonFiniteNumberLiteralError
  | ZslUnexpectedCharacterError
  | ZslUnsupportedEscapeError
  | ZslUnterminatedStringError
)['code']

const tokenErrors = {
  INVALID_STRING_CHARACTER: ZslInvalidStringCharacterError,
  MISSING_FRACTION_DIGIT: ZslMissingFractionDigitError,
  NON_FINITE_NUMBER_LITERAL: ZslNonFiniteNumberLiteralError,
  UNEXPECTED_CHARACTER: ZslUnexpectedCharacterError,
  UNSUPPORTED_ESCAPE: ZslUnsupportedEscapeError,
  UNTERMINATED_STRING: ZslUnterminatedStringError,
} satisfies {
  [Code in TokenErrorCode]: new (
    span: SourceSpan,
  ) => ZslSyntaxError & { readonly code: Code }
}

interface TokenError {
  readonly code: TokenErrorCode
  readonly span: SourceSpan
}

type ScannedValue = { readonly span: SourceSpan } & (
  | {
      readonly kind: 'string'
      readonly value: string
      readonly terminated: true
    }
  | { readonly kind: 'number'; readonly value: NumericValue }
  | { readonly kind: 'boolean'; readonly value: boolean }
  | { readonly kind: 'null'; readonly value: null }
)

type ScannedSuccess =
  | Exclude<Token, { readonly kind: 'literal' }>
  | ScannedValue

type ScannedError = {
  readonly span: SourceSpan
  readonly error: TokenError
} & (
  | { readonly kind: 'string'; readonly terminated: boolean }
  | {
      readonly kind: Exclude<ScannedSuccess['kind'], 'eof' | 'string'> | 'error'
    }
)

export type ScannedToken =
  | (ScannedSuccess & { readonly error?: never })
  | ScannedError

type ScannedTokenAt = Exclude<ScannedToken, { readonly kind: 'eof' }>

const stringEscapes = new Map([
  ['\\', '\\'],
  ["'", "'"],
  ['"', '"'],
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
])
const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: 'grapheme',
})

export function hasOwnTokenError(token: ScannedToken): token is ScannedError {
  return Object.hasOwn(token, 'error') && token.error !== undefined
}

export function readToken(
  source: string,
  offset = 0,
  limit = source.length,
): Token {
  const token = scanToken(source, offset, limit)
  if (hasOwnTokenError(token)) {
    const { code, span } = token.error
    throw new tokenErrors[code](span)
  }
  switch (token.kind) {
    case 'string':
    case 'number':
    case 'boolean':
    case 'null':
      return { kind: 'literal', value: token.value, span: token.span }
    default:
      return token
  }
}

export function scanToken(
  source: string,
  offset = 0,
  limit = source.length,
): ScannedToken {
  let start = offset
  while (start < limit && /[ \t\r\n]/.test(source.charAt(start))) {
    start++
  }
  if (start > offset) {
    const error = graphemeBoundaryError(source, offset, start, limit)
    if (error !== undefined) {
      return { kind: 'error', span: errorTokenSpan(source, error.span), error }
    }
  }
  if (start === limit) {
    return { kind: 'eof', span: { start, end: start } }
  }
  const token = scanTokenAt(source, start, limit)
  const hasError = hasOwnTokenError(token)
  if (hasError && token.kind !== 'number' && token.kind !== 'string') {
    return token
  }
  const error = graphemeBoundaryError(source, start, token.span.end, limit)
  if (error === undefined) {
    return token
  }
  const span = errorTokenSpan(source, error.span, token.span)
  // 문자열 내부 오류가 글자 경계 오류보다 먼저다. 숫자는 글자 경계 오류를 우선한다.
  return token.kind === 'string'
    ? {
        kind: 'string',
        span,
        terminated: token.terminated,
        error: hasError ? token.error : error,
      }
    : { kind: token.kind, span, error }
}

function scanTokenAt(
  source: string,
  start: number,
  limit: number,
): ScannedTokenAt {
  for (
    let end = Math.min(start + maxBinaryOperatorLength, limit, source.length);
    end > start;
    end--
  ) {
    const spelling = source.slice(start, end)
    if (isBinaryOperator(spelling)) {
      return {
        kind: 'operator',
        operator: spelling,
        span: { start, end },
      }
    }
  }

  const character = source.charAt(start)
  switch (character) {
    case '?':
      return { kind: 'question', span: { start, end: start + 1 } }
    case ':':
      return start + 1 < limit && source.charAt(start + 1) === ':'
        ? { kind: 'pathSeparator', span: { start, end: start + 2 } }
        : { kind: 'colon', span: { start, end: start + 1 } }
    case '(':
      return { kind: 'leftParen', span: { start, end: start + 1 } }
    case ')':
      return { kind: 'rightParen', span: { start, end: start + 1 } }
    case ',':
      return { kind: 'comma', span: { start, end: start + 1 } }
  }
  if (isStringQuote(character)) {
    return scanString(source, start, limit, character)
  }
  if (/[0-9]/.test(character)) {
    return scanNumber(source, start, limit)
  }
  if (/[a-zA-Z_]/.test(character)) {
    return scanIdentifier(source, start, limit)
  }
  const error: TokenError = {
    code: 'UNEXPECTED_CHARACTER',
    span: graphemeSpanAt(source, start, limit),
  }
  const kind = /\p{ID_Start}/u.test(
    source.slice(start, characterEnd(source, start, limit)),
  )
    ? 'identifier'
    : 'error'
  return { kind, span: errorTokenSpan(source, error.span), error }
}

function errorTokenSpan(
  source: string,
  errorSpan: SourceSpan,
  scannedSpan?: SourceSpan,
): SourceSpan {
  const start = scannedSpan?.start ?? errorSpan.start
  const scannedEnd = scannedSpan?.end ?? start
  const end = Math.max(start + 1, errorSpan.end, scannedEnd)
  // 이미 읽은 문자열의 따옴표는 토큰에 포함한다.
  const quoteSearchStart = Math.max(start + 1, errorSpan.start, scannedEnd)
  for (let index = quoteSearchStart; index < end; index++) {
    if (isStringQuote(source.charAt(index))) {
      return { start, end: index }
    }
  }
  return { start, end }
}

function graphemeBoundaryError(
  source: string,
  start: number,
  end: number,
  limit: number,
): TokenError | undefined {
  if (end === limit || source.charCodeAt(end) < 0x80) {
    return
  }
  const span = graphemeSpanAt(source, start, limit, end - 1)
  if (span.end > end) {
    return { code: 'UNEXPECTED_CHARACTER', span }
  }
}

function graphemeSpanAt(
  source: string,
  start: number,
  limit: number,
  offset = start,
): SourceSpan {
  for (let windowSize = 64; ; windowSize *= 2) {
    let windowEnd = Math.min(offset + windowSize, limit)
    // 창 끝에서 서로게이트 쌍을 자르면 글자 경계가 달라질 수 있다.
    if (windowEnd < limit) {
      const lastCodeUnit = source.charCodeAt(windowEnd - 1)
      const nextCodeUnit = source.charCodeAt(windowEnd)
      if (
        lastCodeUnit >= 0xd800 &&
        lastCodeUnit <= 0xdbff &&
        nextCodeUnit >= 0xdc00 &&
        nextCodeUnit <= 0xdfff
      ) {
        windowEnd++
      }
    }
    const grapheme = graphemeSegmenter
      .segment(source.slice(start, windowEnd))
      .containing(offset - start)
    if (grapheme === undefined) {
      return { start: offset, end: offset }
    }
    const graphemeStart = start + grapheme.index
    const graphemeEnd = graphemeStart + grapheme.segment.length
    if (graphemeEnd < windowEnd || windowEnd === limit) {
      return { start: graphemeStart, end: graphemeEnd }
    }
  }
}

function scanString(
  source: string,
  start: number,
  limit: number,
  quote: StringQuote,
): ScannedTokenAt {
  let value = ''
  let error: TokenError | undefined
  const end = scanQuotedString(
    source,
    start,
    limit,
    quote,
    (character, rawStart, escaped) => {
      if (error !== undefined) {
        return
      }
      if (escaped) {
        const decoded = stringEscapes.get(character)
        if (decoded === undefined) {
          error = {
            code: 'UNSUPPORTED_ESCAPE',
            span: {
              start: rawStart,
              end: characterEnd(source, rawStart + 1, limit),
            },
          }
          return
        }
        value += decoded
        return
      }
      if (character.charCodeAt(0) < 0x20) {
        error = {
          code: 'INVALID_STRING_CHARACTER',
          span: { start: rawStart, end: rawStart + 1 },
        }
        return
      }
      value += character
    },
  )
  const span = { start, end: end ?? limit }
  if (error !== undefined || end === undefined) {
    return {
      kind: 'string',
      span,
      terminated: end !== undefined,
      error: error ?? { code: 'UNTERMINATED_STRING', span },
    }
  }
  return { kind: 'string', value, span, terminated: true }
}

function scanNumber(
  source: string,
  start: number,
  limit: number,
): ScannedTokenAt {
  const integerEnd = digitEnd(source, start, limit)
  let end = integerEnd
  if (end < limit && source.charAt(end) === '.') {
    const fractionStart = end + 1
    const fractionEnd = digitEnd(source, fractionStart, limit)
    if (fractionStart === fractionEnd) {
      return {
        kind: 'number',
        span: { start, end: fractionStart },
        error: {
          code: 'MISSING_FRACTION_DIGIT',
          span: { start: end, end: fractionStart },
        },
      }
    }
    end = fractionEnd
  }
  const raw = source.slice(start, end)
  const value = Number(raw)
  const span = { start, end }
  if (!Number.isFinite(value)) {
    return {
      kind: 'number',
      span,
      error: { code: 'NON_FINITE_NUMBER_LITERAL', span },
    }
  }
  return {
    kind: 'number',
    value:
      end === integerEnd && !Number.isSafeInteger(value) ? BigInt(raw) : value,
    span,
  }
}

function digitEnd(source: string, start: number, limit: number): number {
  let end = start
  while (end < limit && /[0-9]/.test(source.charAt(end))) {
    end++
  }
  return end
}

function scanIdentifier(
  source: string,
  start: number,
  limit: number,
): ScannedTokenAt {
  let end = start + 1
  while (end < limit && /[a-zA-Z0-9_]/.test(source.charAt(end))) {
    end++
  }
  const name = source.slice(start, end)
  const span = { start, end }
  switch (name) {
    case 'true':
    case 'false':
      return { kind: 'boolean', value: name === 'true', span }
    case 'null':
      return { kind: 'null', value: null, span }
    default:
      return { kind: 'identifier', name, span }
  }
}

function characterEnd(source: string, start: number, limit: number): number {
  const length = (source.codePointAt(start) ?? 0) > 0xffff ? 2 : 1
  return Math.min(start + length, limit)
}
