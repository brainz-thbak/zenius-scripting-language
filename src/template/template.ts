import type { TemplateAst, TemplatePart } from '../ast/index.js'
import { checkExpression } from '../checker/index.js'
import { ZslUnterminatedTemplateExpressionError } from '../exception/index.js'
import { parseExpression } from '../parser/index.js'
import { segmentTemplate } from './segments.js'

export function compileTemplate(source: string): TemplateAst {
  const parts: TemplatePart[] = []
  for (const segment of segmentTemplate(source)) {
    if (segment.kind === 'text') {
      parts.push({ kind: 'text', value: segment.value })
      continue
    }
    if (!segment.closed) {
      throw new ZslUnterminatedTemplateExpressionError(segment.span)
    }
    const expression = parseExpression(source, segment.expressionSpan)
    checkExpression(expression)
    parts.push({ kind: 'expression', expression })
  }
  return parts
}
