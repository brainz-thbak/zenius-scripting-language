import type { LiteralValue } from '../ast/index.js'

// 자체 데이터 속성만 읽고 getter와 setter는 호출하지 않는다.
// 정확히 일치하는 키가 없으면 NFC로 정규화한 이름을 비교하고, 둘 이상이 일치하면 찾지 못한 것으로 본다.
export function readOwnValue(target: unknown, key: string): unknown {
  if (target === null || typeof target !== 'object') {
    return undefined
  }
  const descriptor = findOwnPropertyDescriptor(target, key)
  return descriptor && Object.hasOwn(descriptor, 'value')
    ? descriptor.value
    : undefined
}

// 경로 조회의 최종값으로 돌려줄 수 있는 값이면 그 값을, 아니면 undefined를 돌려준다.
// 조회할 수 없는 경로와 undefined는 null이다.
export function toLookupResult(value: unknown): LiteralValue | undefined {
  if (value === undefined || value === null) {
    return null
  }
  if (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return value
  }
  return undefined
}

function findOwnPropertyDescriptor(
  object: object,
  key: string,
): PropertyDescriptor | undefined {
  const exact = Object.getOwnPropertyDescriptor(object, key)
  if (exact !== undefined) {
    return exact
  }

  const normalizedKey = key.normalize('NFC')
  let matchingKey: string | undefined
  for (const ownKey of Object.getOwnPropertyNames(object)) {
    if (ownKey.normalize('NFC') !== normalizedKey) {
      continue
    }
    if (matchingKey !== undefined) {
      return undefined
    }
    matchingKey = ownKey
  }

  return matchingKey === undefined
    ? undefined
    : Object.getOwnPropertyDescriptor(object, matchingKey)
}
