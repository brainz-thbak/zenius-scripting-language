import type { ZslSchema, ZslSchemaField } from '@rnd2/zsl'
import type { ParsedContext } from './evaluate'

export function contextSchema(context: ParsedContext): ZslSchema {
  if (context.kind !== 'valid') return []

  const schema: ZslSchemaField[] = []
  const pending: { value: object; fields: ZslSchemaField[] }[] = [
    { value: context.value, fields: schema },
  ]
  for (let entry = pending.pop(); entry !== undefined; entry = pending.pop()) {
    const entries: [string, unknown][] = Object.entries(entry.value)
    for (const [name, child] of entries) {
      if (
        typeof child === 'object' &&
        child !== null &&
        !Array.isArray(child)
      ) {
        const fields: ZslSchemaField[] = []
        entry.fields.push({ name, fields })
        pending.push({ value: child, fields })
      } else {
        entry.fields.push({ name })
      }
    }
  }
  return schema
}
