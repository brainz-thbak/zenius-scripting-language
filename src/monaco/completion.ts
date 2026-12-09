import type { languages } from 'monaco-editor'
import type { ZSL } from '../zsl/zsl.js'
import { readModelSchema } from './model-schemas.js'

const triggerCharacters = [':', "'", '"']
const propertyKind = 9
const codiconPattern = /\$\([A-Za-z0-9-]+(?:~[A-Za-z]+)?\)/g

export function createCompletionProvider(
  zsl: ZSL,
): languages.CompletionItemProvider {
  return {
    triggerCharacters: [...triggerCharacters],
    provideCompletionItems(model, position) {
      const { maxInputLength } = zsl
      if (
        maxInputLength !== undefined &&
        model.getValueLength() > maxInputLength
      ) {
        return { suggestions: [] }
      }
      const schema = readModelSchema(model)
      const source = model.getValue()
      const offset = model.getOffsetAt(position)
      const { span, items } = zsl.complete(source, offset, { schema })
      const start = model.getPositionAt(span.start)
      const end = model.getPositionAt(span.end)
      if (items.length === 0 || start.lineNumber !== end.lineNumber) {
        return { suggestions: [] }
      }
      const range = {
        startLineNumber: start.lineNumber,
        startColumn: start.column,
        endLineNumber: end.lineNumber,
        endColumn: end.column,
      }
      const typed = source.slice(span.start, offset)
      const width = String(items.length - 1).length
      return {
        // monaco 가 다시 요청할 때마다 엔진이 새 접두사로 다시 거르게 한다.
        incomplete: true,
        suggestions: items.map(({ text }, index) => ({
          label: text.replace(codiconPattern, '\\$&'),
          insertText: text,
          kind: propertyKind,
          range,
          // 퍼지 점수와 단어 거리가 같은 후보 사이에서 스키마 순서를 지킨다.
          sortText: String(index).padStart(width, '0'),
          filterText: typed || text,
        })),
      }
    },
  }
}
