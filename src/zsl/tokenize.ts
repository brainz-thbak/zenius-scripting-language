import {
  hasOwnTokenError,
  type ScannedToken,
  scanToken,
} from '../lexer/index.js'
import { segmentTemplate } from '../template/segments.js'
import type { ZslToken } from './types.js'

export function tokenizeTemplate(source: string): readonly ZslToken[] {
  const tokens: ZslToken[] = []
  for (const segment of segmentTemplate(source)) {
    if (segment.kind === 'text') {
      tokens.push({ kind: 'text', span: segment.span })
      continue
    }

    const { start, end } = segment.expressionSpan
    tokens.push({
      kind: 'templateOpen',
      span: { start: segment.span.start, end: start },
      terminated: segment.closed,
    })
    let offset = start
    while (true) {
      const token = scanToken(source, offset, end)
      if (token.kind === 'eof') {
        break
      }
      tokens.push(toPublicToken(token))
      offset = token.span.end
    }
    if (segment.closed) {
      tokens.push({
        kind: 'templateClose',
        span: { start: end, end: segment.span.end },
      })
    }
  }
  return tokens
}

function toPublicToken(
  token: Exclude<ScannedToken, { readonly kind: 'eof' }>,
): ZslToken {
  if (hasOwnTokenError(token)) {
    const { kind, span, error } = token
    return kind === 'string'
      ? { kind, span, terminated: token.terminated, error }
      : { kind, span, error }
  }
  const { kind, span } = token
  return kind === 'string'
    ? { kind, span, terminated: token.terminated }
    : { kind, span }
}
