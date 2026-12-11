import type { ExpressionAst, TemplateAst, TemplatePart } from '../ast/index.js'
import {
  evaluateExpression,
  joinWithinOutputLimit,
  renderValue,
} from '../evaluator/index.js'
import { ZslUnsupportedExpressionNodeError } from '../exception/index.js'
import type { ExpressionContract, ZslContext } from './types.js'

export class Expression implements ExpressionContract {
  readonly #ast: TemplateAst
  readonly #maxOutputLength: number | undefined
  readonly #timeZone: string | undefined

  constructor(ast: TemplateAst, maxOutputLength?: number, timeZone?: string) {
    this.#ast = ast
    this.#maxOutputLength = maxOutputLength
    this.#timeZone = timeZone
  }

  getAstSnapshot(): TemplateAst {
    return copyTemplateAst(this.#ast)
  }

  evaluate(context?: ZslContext): string {
    if (
      context !== undefined &&
      (typeof context !== 'object' ||
        context === null ||
        Array.isArray(context))
    ) {
      throw new TypeError('ZSL 컨텍스트는 객체여야 합니다.')
    }

    const maxOutputLength = this.#maxOutputLength
    let result = ''
    for (const part of this.#ast) {
      const renderedPart =
        part.kind === 'text'
          ? part.value
          : renderValue(
              evaluateExpression(
                part.expression,
                context,
                maxOutputLength,
                this.#timeZone,
              ),
            )
      result = joinWithinOutputLimit(result, renderedPart, maxOutputLength)
    }
    return result
  }
}

type Mutable<T> = { -readonly [Key in keyof T]: T[Key] }

function copyTemplateAst(ast: TemplateAst): TemplateAst {
  const pending: Mutable<ExpressionAst>[] = []
  const copies = new WeakMap<ExpressionAst, ExpressionAst>()

  const copyNode = <Node extends ExpressionAst>(node: Node): Node => {
    const existing = copies.get(node)
    if (existing !== undefined) {
      return existing as Node
    }
    const copy = { ...node, span: { ...node.span } }
    copies.set(node, copy)
    pending.push(copy)
    return copy
  }

  const snapshot = ast.map(
    (part): TemplatePart =>
      part.kind === 'text'
        ? { ...part }
        : { kind: 'expression', expression: copyNode(part.expression) },
  )
  for (let node = pending.pop(); node; node = pending.pop()) {
    switch (node.kind) {
      case 'literal':
        break
      case 'unary':
        node.operand = copyNode(node.operand)
        break
      case 'binary':
        node.left = copyNode(node.left)
        node.right = copyNode(node.right)
        break
      case 'conditional':
        node.condition = copyNode(node.condition)
        node.whenTrue = copyNode(node.whenTrue)
        node.whenFalse = copyNode(node.whenFalse)
        break
      case 'call':
        node.args = node.args.map(copyNode)
        break
      case 'path':
        node.segments = node.segments.map((segment) =>
          segment.kind === 'name'
            ? { ...segment, span: { ...segment.span } }
            : {
                ...segment,
                expression: copyNode(segment.expression),
                span: { ...segment.span },
              },
        )
        break
      case 'exist':
        node.path = copyNode(node.path)
        break
      case 'list':
        node.path = copyNode(node.path)
        if (node.name === 'COUNT') {
          node.args = []
        } else {
          node.args = [copyNode(node.args[0])]
        }
        break
      default: {
        const _unhandled: never = node
        throw new ZslUnsupportedExpressionNodeError()
      }
    }
  }
  return snapshot
}
