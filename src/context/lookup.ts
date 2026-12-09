import type { LiteralValue } from '../ast/index.js'

// 자체 데이터 속성만 읽고 getter와 setter는 호출하지 않는다.
// 정확히 일치하는 키가 없으면 NFC로 정규화한 이름을 비교하고, 둘 이상이 일치하면 찾지 못한 것으로 본다.
export function readOwnValue(target: unknown, key: string): unknown {
  if (target === null || typeof target !== 'object') {
    return undefined
  }
  return readDataValue(findOwnPropertyDescriptor(target, key))
}

// 배열 인덱스는 정확한 키로만 조회한다. ASCII 숫자 키는 NFC 정규화로 바뀌지 않으므로 결과는 readOwnValue와 같다.
// 없는 인덱스마다 NFC 후보를 찾으면 빈 칸이 많은 배열에서 키 열거가 길이의 제곱으로 늘어난다.
export function readOwnIndex(
  target: readonly unknown[],
  index: number,
): unknown {
  return readDataValue(Object.getOwnPropertyDescriptor(target, index))
}

function readDataValue(descriptor: PropertyDescriptor | undefined): unknown {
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

  const matchingKey = findUniqueNfcKey(Object.getOwnPropertyNames(object), key)
  return matchingKey === undefined
    ? undefined
    : Object.getOwnPropertyDescriptor(object, matchingKey)
}

export function findUniqueNfcKey(
  keys: Iterable<string>,
  key: string,
): string | undefined {
  const normalizedKey = key.normalize('NFC')
  let matchingKey: string | undefined
  for (const candidate of keys) {
    if (candidate.normalize('NFC') !== normalizedKey) {
      continue
    }
    if (matchingKey !== undefined) {
      return undefined
    }
    matchingKey = candidate
  }
  return matchingKey
}
