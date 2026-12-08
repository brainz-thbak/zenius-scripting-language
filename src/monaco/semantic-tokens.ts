import type { editor, languages } from 'monaco-editor'
import { isCallableName } from '../callable-names.js'
import type { ZslToken } from '../zsl/types.js'
import type { ZSL } from '../zsl/zsl.js'

const tokenTypes = [
  'text',
  'delimiter.zsl',
  'variable',
  'property',
  'function',
  'string',
  'number',
  'keyword',
  'operator',
  'delimiter',
  'invalid',
] as const

type TokenType = (typeof tokenTypes)[number]
type TextModel = Pick<
  editor.ITextModel,
  'getValue' | 'getValueLength' | 'getPositionAt' | 'getLineMaxColumn'
>

export function createSemanticTokensProvider(
  zsl: ZSL,
): languages.DocumentSemanticTokensProvider {
  return {
    getLegend: () => ({ tokenTypes: [...tokenTypes], tokenModifiers: [] }),
    provideDocumentSemanticTokens(model, _lastResultId, token) {
      if (token.isCancellationRequested) return null
      const { maxInputLength } = zsl
      if (
        maxInputLength !== undefined &&
        model.getValueLength() > maxInputLength
      ) {
        return { data: new Uint32Array(0) }
      }
      const source = model.getValue()
      return { data: encodeTokens(model, source, zsl.tokenize(source)) }
    },
    releaseDocumentSemanticTokens() {},
  }
}

function encodeTokens(
  model: TextModel,
  source: string,
  tokens: readonly ZslToken[],
): Uint32Array {
  const data: number[] = []
  let previousRow = 0
  let previousColumn = 0

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const type = classifyToken(source, token, tokens[i - 1], tokens[i + 1])
    const typeIndex = tokenTypes.indexOf(type)
    const { start } = token.span
    let { end } = token.span

    if (token.kind === 'error') {
      let next = tokens[i + 1]
      while (next?.kind === 'error' && next.span.start === end) {
        end = next.span.end
        i++
        next = tokens[i + 1]
      }
    }

    const first = model.getPositionAt(start)
    const last = model.getPositionAt(end)
    for (let line = first.lineNumber; line <= last.lineNumber; line++) {
      const maxColumn = model.getLineMaxColumn(line)
      const startColumn =
        line === first.lineNumber ? Math.min(first.column, maxColumn) : 1
      const endColumn =
        line === last.lineNumber ? Math.min(last.column, maxColumn) : maxColumn
      const length = endColumn - startColumn
      if (length <= 0) continue

      const row = line - 1
      const column = startColumn - 1
      const deltaLine = row - previousRow
      const deltaStart = deltaLine === 0 ? column - previousColumn : column
      data.push(deltaLine, deltaStart, length, typeIndex, 0)
      previousRow = row
      previousColumn = column
    }
  }

  return Uint32Array.from(data)
}

function classifyToken(
  source: string,
  token: ZslToken,
  previous: ZslToken | undefined,
  next: ZslToken | undefined,
): TokenType {
  switch (token.kind) {
    case 'text':
    case 'string':
    case 'number':
      return token.kind
    case 'templateOpen':
      return token.terminated ? 'delimiter.zsl' : 'invalid'
    case 'templateClose':
      return 'delimiter.zsl'
    case 'identifier':
    case 'boolean':
    case 'null':
      if (
        previous?.kind === 'pathSeparator' &&
        previous.span.end === token.span.start
      ) {
        return 'property'
      }
      if (
        next?.kind === 'pathSeparator' &&
        token.span.end === next.span.start
      ) {
        return 'variable'
      }
      if (token.kind !== 'identifier') return 'keyword'
      return next?.kind === 'leftParen' &&
        isCallableName(source.slice(token.span.start, token.span.end))
        ? 'function'
        : 'variable'
    case 'operator':
    case 'question':
    case 'colon':
    case 'pathSeparator':
      return 'operator'
    case 'leftParen':
    case 'rightParen':
    case 'comma':
      return 'delimiter'
    case 'error':
      return 'invalid'
  }
}
