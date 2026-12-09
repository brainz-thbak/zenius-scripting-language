import type { SourceSpan } from '../ast/index.js'
import { scanToken } from '../lexer/index.js'
import { isStringQuote, type StringQuote } from '../lexer/quoted-string.js'
import { tokenizeTemplate } from '../zsl/tokenize.js'
import type { ZslToken, ZslTokenKind } from '../zsl/types.js'

interface EditedSegment {
  readonly span: SourceSpan
  readonly prefix: string
  readonly quote?: StringQuote
}

interface PathCompletionPosition extends EditedSegment {
  readonly keys: readonly string[]
}

type BareNameToken = Extract<
  ZslToken,
  { kind: 'identifier' | 'boolean' | 'null' }
>
type StringToken = Extract<ZslToken, { kind: 'string' }>

const blockedAdjacentKinds = new Set<ZslTokenKind>([
  'number',
  'error',
  'string',
  'leftParen',
])

const operandStartKinds = new Set<ZslTokenKind>([
  'templateOpen',
  'leftParen',
  'comma',
  'operator',
  'question',
  'colon',
])

export function findPathCompletion(
  source: string,
  offset: number,
): PathCompletionPosition | undefined {
  const tokens = tokenizeTemplate(source)
  const index = tokens.findIndex((token) => token.span.end >= offset)
  const token = tokens[index]
  if (token === undefined || offset < token.span.start) {
    return undefined
  }

  if (token.kind === 'pathSeparator' && token.span.end === offset) {
    const next = tokens[index + 1]
    if (next?.span.start === offset) {
      if (isBareNameToken(next)) {
        return readEditedPath(source, offset, tokens, index + 1)
      }
      if (blockedAdjacentKinds.has(next.kind)) {
        return undefined
      }
    }
    const keys = readPathKeys(source, tokens, index)
    return keys === undefined
      ? undefined
      : { keys, span: { start: offset, end: offset }, prefix: '' }
  }
  return readEditedPath(source, offset, tokens, index)
}

function isBareNameToken(token: ZslToken | undefined): token is BareNameToken {
  const kind = token?.kind
  return kind === 'identifier' || kind === 'boolean' || kind === 'null'
}

function readEditedPath(
  source: string,
  offset: number,
  tokens: readonly ZslToken[],
  index: number,
): PathCompletionPosition | undefined {
  const token = tokens[index]
  if (
    token === undefined ||
    (token.kind !== 'string' && !isBareNameToken(token))
  ) {
    return undefined
  }

  let first = index
  let next = tokens[index + 1]
  let { start, end } = token.span
  if (isBareNameToken(token)) {
    let previous = tokens[first - 1]
    while (isBareNameToken(previous) && previous.span.end === start) {
      first--
      start = previous.span.start
      previous = tokens[first - 1]
    }
    let last = index
    while (isBareNameToken(next) && next.span.start === end) {
      end = next.span.end
      last++
      next = tokens[last + 1]
    }
    if (next?.span.start === end && blockedAdjacentKinds.has(next.kind)) {
      return undefined
    }
  }

  const separator = tokens[first - 1]
  if (separator?.kind !== 'pathSeparator' || separator.span.end !== start) {
    return undefined
  }

  const edit =
    token.kind === 'string'
      ? readStringEdit(source, offset, token, next)
      : { span: { start, end }, prefix: source.slice(start, offset) }
  if (edit === undefined) {
    return undefined
  }
  const keys = readPathKeys(source, tokens, first - 1)
  return keys === undefined ? undefined : { ...edit, keys }
}

function readStringEdit(
  source: string,
  offset: number,
  token: StringToken,
  next: ZslToken | undefined,
): EditedSegment | undefined {
  const { start, end } = token.span
  const quote = source.charAt(start)
  if (
    offset === start ||
    (token.terminated && offset === end) ||
    !isStringQuote(quote)
  ) {
    return undefined
  }

  // 닫는 따옴표를 붙여 기존 렉서로 접두사를 읽는다.
  const prefix = source.slice(start, offset) + quote
  const value = readStringValue(prefix, 0, prefix.length)
  if (value === undefined) {
    return undefined
  }
  const replaceToken =
    token.terminated && !/[}\r\n]|\$\{/.test(source.slice(offset, end))
  if (
    replaceToken &&
    next?.span.start === end &&
    (blockedAdjacentKinds.has(next.kind) || isBareNameToken(next))
  ) {
    return undefined
  }
  return {
    span: { start, end: replaceToken ? end : offset },
    prefix: value,
    quote,
  }
}

function readStringValue(
  source: string,
  start: number,
  end: number,
): string | undefined {
  const token = scanToken(source, start, end)
  if (
    token.kind === 'string' &&
    token.error === undefined &&
    token.span.end === end
  ) {
    return token.value
  }
}

function readPathKeys(
  source: string,
  tokens: readonly ZslToken[],
  index: number,
): readonly string[] | undefined {
  const keys: string[] = []
  let separator = tokens[index]
  while (separator?.kind === 'pathSeparator' && separator.error === undefined) {
    const segment = tokens[index - 1]
    if (
      segment === undefined ||
      segment.span.end !== separator.span.start ||
      segment.error !== undefined ||
      (segment.kind !== 'string' && !isBareNameToken(segment))
    ) {
      return undefined
    }
    const { start, end } = segment.span
    const key =
      segment.kind === 'string'
        ? readStringValue(source, start, end)
        : source.slice(start, end)
    if (key === undefined) {
      return undefined
    }
    keys.push(key)

    index -= 2
    separator = tokens[index]
    if (separator === undefined || operandStartKinds.has(separator.kind)) {
      return keys.reverse()
    }
    if (separator.span.end !== start) {
      return undefined
    }
  }
}
