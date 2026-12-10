import { callableNames } from '../callable-names.js'
import { findUniqueNfcKey } from '../context/lookup.js'
import type { StringQuote } from '../lexer/quoted-string.js'
import type {
  ZslCompleteOptions,
  ZslCompletion,
  ZslCompletionItem,
} from '../zsl/types.js'
import { findCompletionPosition } from './path-position.js'

export function completeTemplate(
  source: string,
  offset: number,
  options: ZslCompleteOptions | undefined,
): ZslCompletion {
  const empty = { span: { start: offset, end: offset }, items: [] }
  const position = findCompletionPosition(source, offset)
  if (position === undefined) {
    return empty
  }

  const { span, prefix } = position
  const foldedPrefix = fold(prefix)
  const items: ZslCompletionItem[] = []
  if (position.kind === 'path' || position.allowKeys) {
    const schema: unknown = options?.schema
    if (schema !== undefined) {
      const fields =
        position.kind === 'path'
          ? findChildFields(schema, position.keys)
          : readFields(schema)
      const quote = position.kind === 'path' ? position.quote : undefined
      const suffix =
        position.kind === 'operand' && position.appendSeparator ? '::' : ''
      for (const key of fields?.keys() ?? []) {
        if (matchesPrefix(key, foldedPrefix)) {
          const text = formatKey(key, quote)
          if (text !== undefined) {
            items.push({ kind: 'pathKey', text: text + suffix, key })
          }
        }
      }
    }
  }
  if (position.kind === 'operand' && position.allowFunctions) {
    for (const name of callableNames) {
      if (name.toLowerCase().startsWith(foldedPrefix)) {
        items.push({ kind: 'function', text: name })
      }
    }
  }
  return items.length === 0 ? empty : { span, items }
}

function fold(value: string): string {
  return value.toLowerCase().replaceAll('ς', 'σ')
}

function matchesPrefix(key: string, foldedPrefix: string): boolean {
  if (foldedPrefix.length === 0) return true
  // 소문자로 바꾸면 글자의 길이나 문맥에 따른 형태가 달라질 수 있어 앞부분을 길이별로 끊어 접는다.
  for (let end = Math.min(key.length, foldedPrefix.length); end > 0; end--) {
    const folded = fold(key.slice(0, end))
    if (folded === foldedPrefix) return true
    if (folded.length < foldedPrefix.length) break
  }
  return false
}

type FieldsByName = ReadonlyMap<string, readonly unknown[] | undefined>

function isFieldList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value)
}

function readFields(list: unknown): FieldsByName {
  if (!isFieldList(list)) {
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
    if (children !== undefined && !isFieldList(children)) {
      throw new TypeError('스키마 필드의 fields는 배열이어야 합니다.')
    }
    fields.set(name, children)
  }
  return fields
}

function findChildFields(
  schema: unknown,
  keys: readonly string[],
): FieldsByName | undefined {
  let fields = readFields(schema)
  for (const key of keys) {
    const name = fields.has(key) ? key : findUniqueNfcKey(fields.keys(), key)
    const children = name === undefined ? undefined : fields.get(name)
    if (children === undefined) {
      return undefined
    }
    fields = readFields(children)
  }
  return fields
}

const keyEscapes = new Map([
  ['\\', '\\\\'],
  ['\n', '\\n'],
  ['\r', '\\r'],
  ['\t', '\\t'],
])

function formatKey(
  key: string,
  quote: StringQuote | undefined,
): string | undefined {
  if (quote === undefined && /^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
    return key
  }

  const delimiter = quote ?? "'"
  let text = delimiter
  for (const character of key) {
    const escaped = keyEscapes.get(character)
    if (escaped !== undefined) {
      text += escaped
    } else if (character === delimiter) {
      text += `\\${character}`
    } else if (character.charCodeAt(0) < 0x20) {
      return undefined
    } else {
      text += character
    }
  }
  return text + delimiter
}
