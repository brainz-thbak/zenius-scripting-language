import type { ExpressionAst, PathAst } from '../ast/index.js'
import type { ZslDiagnostic } from '../exception/index.js'
import { readTemplate } from '../template/template.js'
import { type FieldList, readFieldList } from './field-list.js'

type ReadList = (list: unknown) => FieldList

// 파싱·검사 오류가 없는 ${} 구간의 정적 경로를 스키마와 대조한다. 진단은 원문 순서다.
export function checkTemplatePaths(
  source: string,
  schema: unknown,
  timeZone?: string,
): ZslDiagnostic[] {
  const lists = new Map<unknown, FieldList>()
  const readList: ReadList = (list) => {
    let read = lists.get(list)
    if (read === undefined) {
      read = readFieldList(list)
      lists.set(list, read)
    }
    return read
  }

  const diagnostics: ZslDiagnostic[] = []
  for (const part of readTemplate(source, timeZone)) {
    if (part.kind === 'expression') {
      checkExpressionPaths(part.expression, schema, readList, diagnostics)
    }
  }
  return diagnostics
}

// 자식을 원문의 역순으로 쌓아 원문 순서로 방문한다.
function checkExpressionPaths(
  expression: ExpressionAst,
  schema: unknown,
  readList: ReadList,
  diagnostics: ZslDiagnostic[],
): void {
  const pending = [expression]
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
        for (let index = node.args.length - 1; index >= 0; index--) {
          pending.push(node.args[index])
        }
        break
      case 'path':
        // 키를 보는 구간은 첫 계산 구간 앞이므로 이 경로의 진단은 계산식 안의 진단보다 원문에서 앞선다.
        checkStaticKeys(node, schema, readList, diagnostics)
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
      default: {
        const _unhandled: never = node
      }
    }
  }
}

function checkStaticKeys(
  path: PathAst,
  schema: unknown,
  readList: ReadList,
  diagnostics: ZslDiagnostic[],
): void {
  let children: unknown = schema
  for (const segment of path.segments) {
    // 계산 구간의 키는 평가 전에는 알 수 없다.
    if (segment.kind === 'computed') return
    const list = readList(children)
    const name = list.findName(segment.name)
    if (name === undefined) {
      diagnostics.push({
        code: 'UNKNOWN_PATH_KEY',
        message: `스키마에 없는 키 '${segment.name}'입니다.`,
        span: segment.span,
      })
      return
    }
    children = list.fields.get(name)
    // fields 를 생략한 키 아래는 모름이다.
    if (children === undefined) return
  }
}
