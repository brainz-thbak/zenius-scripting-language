import type { SourceSpan } from '../ast/index.js'
import { isStringQuote, scanQuotedString } from '../lexer/quoted-string.js'

export interface TemplateTextSegment {
  readonly kind: 'text'
  readonly span: SourceSpan
  readonly value: string
}

export interface TemplateExpressionSegment {
  readonly kind: 'expression'
  readonly span: SourceSpan
  readonly expressionSpan: SourceSpan
  readonly closed: boolean
}

export type TemplateSegment = TemplateTextSegment | TemplateExpressionSegment

// 템플릿 전체를 먼저 훑지 않고 앞 구간부터 하나씩 낸다.
// 텍스트 구간의 span은 `\${` 이스케이프와 짝지은 역슬래시를 포함한 원문 범위이고, value는 이스케이프를 푼 값이다.
export function* segmentTemplate(source: string): Generator<TemplateSegment> {
  let segmentStart = 0
  let cursor = 0
  let text = ''

  for (
    let opener = source.indexOf('${');
    opener !== -1;
    opener = source.indexOf('${', cursor)
  ) {
    let backslashStart = opener
    while (
      backslashStart > cursor &&
      source.charAt(backslashStart - 1) === '\\'
    ) {
      backslashStart--
    }
    const backslashCount = opener - backslashStart
    text += source.slice(cursor, backslashStart)
    text += '\\'.repeat(Math.floor(backslashCount / 2))

    const expressionStart = opener + 2
    if (backslashCount % 2 !== 0) {
      text += '${'
      cursor = expressionStart
      continue
    }
    if (segmentStart < opener) {
      yield {
        kind: 'text',
        span: { start: segmentStart, end: opener },
        value: text,
      }
      text = ''
    }

    const expressionEnd = findExpressionEnd(source, expressionStart)
    const closed = expressionEnd < source.length
    yield {
      kind: 'expression',
      span: { start: opener, end: closed ? expressionEnd + 1 : expressionEnd },
      expressionSpan: { start: expressionStart, end: expressionEnd },
      closed,
    }
    if (!closed) {
      return
    }
    cursor = expressionEnd + 1
    segmentStart = cursor
  }

  text += source.slice(cursor)
  if (segmentStart < source.length) {
    yield {
      kind: 'text',
      span: { start: segmentStart, end: source.length },
      value: text,
    }
  }
}

function findExpressionEnd(source: string, start: number): number {
  const limit = source.length
  for (let index = start; index < limit; ) {
    const character = source.charAt(index)
    if (character === '}') {
      return index
    }
    index = isStringQuote(character)
      ? (scanQuotedString(source, index, limit, character) ?? limit)
      : index + 1
  }
  return limit
}
