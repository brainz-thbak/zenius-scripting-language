import type { SourceSpan, TemplateAst, TemplatePart } from '../ast/index.js'
import { checkExpression } from '../checker/index.js'
import {
  ZslSyntaxError,
  ZslUnterminatedTemplateExpressionError,
  ZslValidationError,
} from '../exception/index.js'
import { parseExpression } from '../parser/index.js'
import { segmentTemplate } from './segments.js'

export interface TemplateSegmentError {
  readonly kind: 'error'
  readonly error: ZslSyntaxError | ZslValidationError
}

export type TemplateSegmentResult = TemplatePart | TemplateSegmentError

// compileTemplate 과 진단이 같은 결과를 읽으므로 첫 진단은 compile() 이 던지는 오류 객체와 같다.
// 한 구간 안에서는 구간 전체를 파싱한 뒤 검사하므로 파싱 오류가 검사 오류보다 먼저다.
// ZslSyntaxError · ZslValidationError 가 아닌 예외는 엔진 버그이므로 그대로 던진다.
export function* readTemplate(
  source: string,
  timeZone?: string,
): Generator<TemplateSegmentResult> {
  for (const segment of segmentTemplate(source)) {
    if (segment.kind === 'text') {
      yield { kind: 'text', value: segment.value }
      continue
    }
    if (!segment.closed) {
      yield {
        kind: 'error',
        error: new ZslUnterminatedTemplateExpressionError(segment.span),
      }
      continue
    }
    yield readExpressionSegment(source, segment.expressionSpan, timeZone)
  }
}

function readExpressionSegment(
  source: string,
  span: SourceSpan,
  timeZone: string | undefined,
): TemplateSegmentResult {
  try {
    const expression = parseExpression(source, span)
    checkExpression(expression, timeZone)
    return { kind: 'expression', expression }
  } catch (error) {
    if (
      error instanceof ZslSyntaxError ||
      error instanceof ZslValidationError
    ) {
      return { kind: 'error', error }
    }
    throw error
  }
}

export function compileTemplate(
  source: string,
  timeZone?: string,
): TemplateAst {
  const parts: TemplatePart[] = []
  for (const result of readTemplate(source, timeZone)) {
    if (result.kind === 'error') {
      throw result.error
    }
    parts.push(result)
  }
  return parts
}
