import type { ZslSchema, ZslSchemaField } from '@rnd2/zsl'
import type { ParsedContext } from './evaluate'

export function contextSchema(context: ParsedContext): ZslSchema | undefined {
  // 키를 알 수 없으므로 경로 경고를 내지 않는다.
  if (context.kind !== 'valid') return undefined

  const schema: ZslSchemaField[] = []
  const pending: { value: object; fields: ZslSchemaField[] }[] = [
    { value: context.value, fields: schema },
  ]
  for (let entry = pending.pop(); entry !== undefined; entry = pending.pop()) {
    const entries: [string, unknown][] = Object.entries(entry.value)
    for (const [name, child] of entries) {
      // 배열의 하위 키는 모름으로 두고, 원시값과 null 은 하위 키가 없다.
      if (Array.isArray(child)) {
        entry.fields.push({ name })
        continue
      }
      const fields: ZslSchemaField[] = []
      entry.fields.push({ name, fields })
      if (typeof child === 'object' && child !== null) {
        pending.push({ value: child, fields })
      }
    }
  }
  return schema
}
