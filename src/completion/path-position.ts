import type { SourceSpan } from '../ast/index.js'
import {
  findFunctionSignature,
  isPathOnlyCallableName,
} from '../callable-names.js'
import { scanToken } from '../lexer/index.js'
import { isStringQuote, type StringQuote } from '../lexer/quoted-string.js'
import { tokenizeTemplate } from '../zsl/tokenize.js'
import type { ZslSignatureHelp, ZslToken, ZslTokenKind } from '../zsl/types.js'

interface EditedSegment {
  readonly span: SourceSpan
  readonly prefix: string
  readonly quote?: StringQuote
}

interface PathCompletionPosition extends EditedSegment {
  readonly kind: 'path'
  readonly keys: readonly string[]
}

interface OperandCompletionPosition {
  readonly kind: 'operand'
  readonly span: SourceSpan
  readonly prefix: string
  readonly allowFunctions: boolean
  readonly allowKeys: boolean
  readonly appendSeparator: boolean
}

type CompletionPosition = PathCompletionPosition | OperandCompletionPosition

type BareNameToken = Extract<
  ZslToken,
  { kind: 'identifier' | 'boolean' | 'null' }
>
type StringToken = Extract<ZslToken, { kind: 'string' }>

const blockedOperandKinds: readonly ZslTokenKind[] = [
  'number',
  'error',
  'string',
]

const blockedOperandNeighbors = new Set(blockedOperandKinds)
const blockedPathNeighbors = new Set<ZslTokenKind>([
  ...blockedOperandKinds,
  'leftParen',
])

const operandStartKinds = new Set<ZslTokenKind>([
  'templateOpen',
  'leftParen',
  'comma',
  'operator',
  'question',
])

export function findCompletionPosition(
  source: string,
  offset: number,
): CompletionPosition | undefined {
  const tokens = tokenizeTemplate(source)
  const index = tokens.findIndex((token) => token.span.end >= offset)
  return (
    findPathCompletion(source, offset, tokens, index) ??
    findOperandCompletion(
      source,
      offset,
      tokens,
      index === -1 ? tokens.length : index,
    )
  )
}

function findPathCompletion(
  source: string,
  offset: number,
  tokens: readonly ZslToken[],
  index: number,
): PathCompletionPosition | undefined {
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
      if (blockedPathNeighbors.has(next.kind)) {
        return undefined
      }
    }
    const keys = readPathKeys(source, tokens, index)
    return keys === undefined
      ? undefined
      : { kind: 'path', keys, span: { start: offset, end: offset }, prefix: '' }
  }
  return readEditedPath(source, offset, tokens, index)
}

function isBareNameToken(token: ZslToken | undefined): token is BareNameToken {
  const kind = token?.kind
  return kind === 'identifier' || kind === 'boolean' || kind === 'null'
}

function readBareName(
  tokens: readonly ZslToken[],
  index: number,
  token: BareNameToken,
) {
  let first = index
  let last = index
  let { start, end } = token.span
  let previous = tokens[first - 1]
  while (isBareNameToken(previous) && previous.span.end === start) {
    first--
    start = previous.span.start
    previous = tokens[first - 1]
  }
  let next = tokens[last + 1]
  while (isBareNameToken(next) && next.span.start === end) {
    last++
    end = next.span.end
    next = tokens[last + 1]
  }
  return { first, span: { start, end }, next }
}

function findOperandCompletion(
  source: string,
  offset: number,
  tokens: readonly ZslToken[],
  index: number,
): OperandCompletionPosition | undefined {
  const token = tokens[index]
  const rightIndex = token?.span.end === offset ? index + 1 : index
  const right = tokens[rightIndex]
  const nameIndex =
    isBareNameToken(token) && token.span.start <= offset ? index : rightIndex
  const name = tokens[nameIndex]
  const edit =
    isBareNameToken(name) &&
    name.span.start <= offset &&
    (name.span.start < offset || tokens[nameIndex - 1]?.span.end === offset)
      ? readBareName(tokens, nameIndex, name)
      : { first: rightIndex, span: { start: offset, end: offset }, next: right }
  const { first, span, next } = edit
  const previous = tokens[first - 1]
  if (
    previous === undefined ||
    previous.span.end > span.start ||
    (right !== undefined &&
      right.span.start < offset &&
      !isBareNameToken(right))
  ) {
    return undefined
  }
  if (
    !operandStartKinds.has(previous.kind) &&
    !(previous.kind === 'colon' && hasUnpairedQuestion(tokens, first - 1))
  ) {
    return undefined
  }
  if (next?.span.start === span.end && blockedOperandNeighbors.has(next.kind)) {
    return undefined
  }
  if (span.start === span.end && startsOperand(source, next)) {
    return undefined
  }

  const caller = tokens[first - 2]
  const pathArgument =
    previous.kind === 'leftParen' &&
    caller?.kind === 'identifier' &&
    isPathOnlyCallableName(source.slice(caller.span.start, caller.span.end))
  const followedByCall = next?.kind === 'leftParen'
  if (pathArgument && followedByCall) {
    return undefined
  }
  const followedBySeparator =
    next?.kind === 'pathSeparator' && next.span.start === span.end
  return {
    kind: 'operand',
    span,
    prefix: source.slice(span.start, offset),
    allowFunctions: !pathArgument && !followedBySeparator,
    allowKeys: !followedByCall,
    appendSeparator: !followedBySeparator,
  }
}

function startsOperand(source: string, token: ZslToken | undefined): boolean {
  return (
    isBareNameToken(token) ||
    (token !== undefined &&
      (blockedPathNeighbors.has(token.kind) ||
        (token.kind === 'operator' &&
          source.slice(token.span.start, token.span.end) === '-')))
  )
}

function hasUnpairedQuestion(
  tokens: readonly ZslToken[],
  colon: number,
): boolean {
  let colons = 0
  for (const index of scanOuterTokens(tokens, colon)) {
    switch (tokens[index].kind) {
      case 'templateOpen':
      case 'templateClose':
      case 'leftParen':
        return false
      case 'colon':
        colons++
        break
      case 'question':
        if (colons === 0) return true
        colons--
        break
    }
  }
  return false
}

export function findSignatureHelp(
  source: string,
  offset: number,
): ZslSignatureHelp | undefined {
  const tokens = tokenizeTemplate(source)
  // 커서에 걸친 토큰은 괄호나 쉼표로 보지 않는다.
  const end = tokens.findIndex((token) => token.span.end > offset)
  let commas = 0
  for (const index of scanOuterTokens(
    tokens,
    end === -1 ? tokens.length : end,
  )) {
    switch (tokens[index].kind) {
      case 'templateOpen':
      case 'templateClose':
        return undefined
      case 'comma':
        commas++
        break
      case 'leftParen': {
        const callee = tokens[index - 1]
        if (!isBareNameToken(callee)) {
          // 묶음 괄호와 경로 계산 구간 괄호 안은 바깥 호출의 같은 인자다.
          commas = 0
          break
        }
        const signature = readCallSignature(source, tokens, index - 1, callee)
        return signature && { signature, activeParameter: commas }
      }
    }
  }
  return undefined
}

function readCallSignature(
  source: string,
  tokens: readonly ZslToken[],
  index: number,
  token: BareNameToken,
) {
  const { first, span } = readBareName(tokens, index, token)
  if (tokens[first - 1]?.kind === 'pathSeparator') {
    return undefined
  }
  for (let name = first; name <= index; name++) {
    const nameToken = tokens[name]
    if (Object.hasOwn(nameToken, 'error') && nameToken.error !== undefined) {
      return undefined
    }
  }
  return findFunctionSignature(source.slice(span.start, span.end))
}

// end 앞 토큰을 뒤로 훑으며 닫힌 괄호 쌍과 그 안쪽을 건너뛴다.
// 템플릿 경계는 괄호 깊이와 관계없이 내준다.
function* scanOuterTokens(
  tokens: readonly ZslToken[],
  end: number,
): Generator<number> {
  let depth = 0
  for (let index = end - 1; index >= 0; index--) {
    const { kind } = tokens[index]
    if (kind === 'rightParen') {
      depth++
    } else if (kind === 'leftParen' && depth > 0) {
      depth--
    } else if (
      depth === 0 ||
      kind === 'templateOpen' ||
      kind === 'templateClose'
    ) {
      yield index
    }
  }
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

  const { first, span, next } = isBareNameToken(token)
    ? readBareName(tokens, index, token)
    : { first: index, span: token.span, next: tokens[index + 1] }
  const { start, end } = span
  if (
    token.kind !== 'string' &&
    next?.span.start === end &&
    blockedPathNeighbors.has(next.kind)
  ) {
    return undefined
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
  return keys === undefined ? undefined : { kind: 'path', ...edit, keys }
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
    (blockedPathNeighbors.has(next.kind) || isBareNameToken(next))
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
    if (
      separator === undefined ||
      separator.kind === 'colon' ||
      operandStartKinds.has(separator.kind)
    ) {
      return keys.reverse()
    }
    if (separator.span.end !== start) {
      return undefined
    }
  }
}
