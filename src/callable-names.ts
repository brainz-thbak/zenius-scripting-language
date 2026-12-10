import type { ListAst } from './ast/index.js'
import { builtinFunctions } from './functions/functions.js'

// EXIST와 목록 연산은 등록 함수가 아니다. 첫 인자로 경로 하나를 받고 그 경로를 값으로 평가하지 않는 전용 구문이다.
export const existKeyword = 'EXIST'

const listOperations = {
  COUNT: true,
  JOIN: true,
  CONTAINS: true,
} satisfies Record<ListAst['name'], true>

export const callableNames: readonly string[] = [
  ...Array.from(builtinFunctions.keys()),
  existKeyword,
  ...Object.keys(listOperations),
]
const callableNameSet = new Set(callableNames)

export function isListOperationName(name: string): name is ListAst['name'] {
  return Object.hasOwn(listOperations, name)
}

export function isPathOnlyCallableName(name: string): boolean {
  return name === existKeyword || isListOperationName(name)
}

export function isCallableName(name: string): boolean {
  return callableNameSet.has(name)
}
