import type { ExpressionAst } from '../ast/index.js'
import { resolveCall } from '../functions/functions.js'

export function checkExpression(ast: ExpressionAst, timeZone?: string): void {
  const pending = [ast]
  for (let node = pending.pop(); node; node = pending.pop()) {
    switch (node.kind) {
      case 'literal':
        break
      case 'unary':
        pending.push(node.operand)
        break
      case 'binary':
        pending.push(node.right, node.left)
        break
      case 'conditional':
        pending.push(node.whenFalse, node.whenTrue, node.condition)
        break
      case 'call':
        resolveCall(node, timeZone)
        for (let index = node.args.length - 1; index >= 0; index--) {
          pending.push(node.args[index])
        }
        break
      case 'path':
        for (let index = node.segments.length - 1; index >= 0; index--) {
          const segment = node.segments[index]
          if (segment.kind === 'computed') {
            pending.push(segment.expression)
          }
        }
        break
      case 'exist':
        pending.push(node.path)
        break
      case 'list':
        pending.push(...node.args, node.path)
        break
    }
  }
}
