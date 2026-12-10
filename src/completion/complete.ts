import { callableNames } from '../callable-names.js'
import type { StringQuote } from '../lexer/quoted-string.js'
import { type FieldList, readFieldList } from '../schema/field-list.js'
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
      const list =
        position.kind === 'path'
          ? findChildList(schema, position.keys)
          : readFieldList(schema)
      const quote = position.kind === 'path' ? position.quote : undefined
      const suffix =
        position.kind === 'operand' && position.appendSeparator ? '::' : ''
      for (const key of list?.fields.keys() ?? []) {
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

function findChildList(
  schema: unknown,
  keys: readonly string[],
): FieldList | undefined {
  let list = readFieldList(schema)
  for (const key of keys) {
    const name = list.findName(key)
    const children = name === undefined ? undefined : list.fields.get(name)
    if (children === undefined) {
      return undefined
    }
    list = readFieldList(children)
  }
  return list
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
