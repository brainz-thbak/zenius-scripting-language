// 스키마 필드 목록 하나를 읽은 결과다. 같은 name 이 여럿이면 처음 것만 담는다.
export interface FieldList {
  readonly fields: ReadonlyMap<string, readonly unknown[] | undefined>
  // 평가와 같이 정확히 같은 이름을 먼저 찾고, 없으면 NFC 로 맞는 이름이 하나일 때 그것을 돌려준다.
  findName(key: string): string | undefined
}

function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value)
}

export function readFieldList(list: unknown): FieldList {
  if (!isUnknownArray(list)) {
    throw new TypeError('스키마의 필드 목록은 배열이어야 합니다.')
  }
  const fields = new Map<string, readonly unknown[] | undefined>()
  for (const field of list) {
    if (field === null || typeof field !== 'object') {
      throw new TypeError('스키마 필드의 name은 문자열이어야 합니다.')
    }
    const name = 'name' in field ? field.name : undefined
    if (typeof name !== 'string') {
      throw new TypeError('스키마 필드의 name은 문자열이어야 합니다.')
    }
    if (fields.has(name)) {
      continue
    }
    const children = 'fields' in field ? field.fields : undefined
    if (children !== undefined && !isUnknownArray(children)) {
      throw new TypeError('스키마 필드의 fields는 배열이어야 합니다.')
    }
    fields.set(name, children)
  }
  let namesByNfc: ReadonlyMap<string, string | undefined> | undefined
  return {
    fields,
    findName(key) {
      if (fields.has(key)) return key
      namesByNfc ??= indexByNfc(fields.keys())
      return namesByNfc.get(key.normalize('NFC'))
    },
  }
}

// NFC 형태가 같은 이름이 둘 이상이면 그 형태의 값은 undefined 다. findUniqueNfcKey 와 같은 결과를 낸다.
function indexByNfc(
  names: Iterable<string>,
): ReadonlyMap<string, string | undefined> {
  const index = new Map<string, string | undefined>()
  for (const name of names) {
    const normalized = name.normalize('NFC')
    index.set(normalized, index.has(normalized) ? undefined : name)
  }
  return index
}
