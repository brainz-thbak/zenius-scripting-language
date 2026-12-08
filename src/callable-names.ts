import type { ListAst } from './ast/index.js'
import { builtinFunctions } from './functions/functions.js'

// EXIST와 목록 연산은 등록 함수가 아니다. 첫 인자로 경로 하나를 받고 그 경로를 값으로 평가하지 않는 전용 구문이다.
export const existKeyword = 'EXIST'

const listOperationNames: ReadonlySet<string> = new Set<ListAst['name']>([
  'COUNT',
  'JOIN',
  'CONTAINS',
])

export function isListOperationName(name: string): name is ListAst['name'] {
  return listOperationNames.has(name)
}

export function isCallableName(name: string): boolean {
  return (
    name === existKeyword ||
    isListOperationName(name) ||
    builtinFunctions.has(name)
  )
}
