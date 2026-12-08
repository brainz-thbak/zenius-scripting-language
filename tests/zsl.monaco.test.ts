import type { languages } from 'monaco-editor'
import { describe, expect, it } from 'vitest'
import { ZSL } from '../src/zsl/index.js'
import { registerZslLanguage, type ZslMonaco } from '../src/zsl/monaco.js'

function mockMonaco() {
  const events: string[] = []
  const registered: languages.ILanguageExtensionPoint[] = []
  const active: {
    monarch?:
      | languages.IMonarchLanguage
      | PromiseLike<languages.IMonarchLanguage>
    semantic?: languages.DocumentSemanticTokensProvider
  } = {}
  const monaco: ZslMonaco = {
    languages: {
      getLanguages: () => registered,
      register(language) {
        events.push(`register ${language.id}`)
        registered.push(language)
      },
      setMonarchTokensProvider(id, language) {
        events.push(`set Monarch ${id}`)
        active.monarch = language
        return {
          dispose() {
            events.push('dispose Monarch')
            delete active.monarch
          },
        }
      },
      registerDocumentSemanticTokensProvider(id, provider) {
        events.push(`set semantic ${id}`)
        active.semantic = provider
        return {
          dispose() {
            events.push('dispose semantic')
            delete active.semantic
          },
        }
      },
    },
  }
  return { monaco, events, active }
}

function mockModel(source: string) {
  const lineStarts = [0]
  for (const eol of source.matchAll(/\r\n?|\n/g)) {
    lineStarts.push(eol.index + eol[0].length)
  }
  const lines = source.split(/\r\n?|\n/)
  return {
    getValue: () => source,
    getValueLength: () => source.length,
    getPositionAt(rawOffset: number) {
      const offset = Math.floor(Math.min(source.length, Math.max(0, rawOffset)))
      const i = lineStarts.findLastIndex((start) => start <= offset)
      return { lineNumber: i + 1, column: offset - lineStarts[i] + 1 }
    },
    getLineMaxColumn: (line: number) => lines[line - 1].length + 1,
  }
}

async function provideTokens(
  provider: languages.DocumentSemanticTokensProvider,
  source: string,
  isCancellationRequested = false,
): Promise<unknown> {
  return Reflect.apply(provider.provideDocumentSemanticTokens, provider, [
    mockModel(source),
    null,
    { isCancellationRequested },
  ])
}

function decodeTokens(
  result: unknown,
  { tokenTypes, tokenModifiers }: languages.SemanticTokensLegend,
): string {
  if (
    typeof result !== 'object' ||
    result === null ||
    !('data' in result) ||
    !(result.data instanceof Uint32Array)
  ) {
    throw new Error('Expected full semantic tokens')
  }
  expect(result).toEqual({ data: result.data })
  expect(tokenTypes).toEqual([
    'text',
    'delimiter.zsl',
    'variable',
    'property',
    'function',
    'string',
    'number',
    'keyword',
    'operator',
    'delimiter',
    'invalid',
  ])
  expect(tokenModifiers).toEqual([])
  expect(result.data.length % 5).toBe(0)
  const decoded: string[] = []
  let line = 1
  let column = 1
  for (let i = 0; i < result.data.length; i += 5) {
    const [deltaLine, deltaStart, length, type, modifiers] =
      result.data.subarray(i, i + 5)
    expect(modifiers).toBe(0)
    line += deltaLine
    column = (deltaLine === 0 ? column : 1) + deltaStart
    decoded.push(`${line}:${column}+${length} ${tokenTypes[type]}`)
  }
  return decoded.join(', ')
}

describe('registerZslLanguage', () => {
  it.each([
    [
      '${a\n+\n1}',
      '1:1+2 delimiter.zsl, 1:3+1 variable, 2:1+1 operator, 3:1+1 number, 3:2+1 delimiter.zsl',
    ],
    [
      '${a\r\n+\r\n1}',
      '1:1+2 delimiter.zsl, 1:3+1 variable, 2:1+1 operator, 3:1+1 number, 3:2+1 delimiter.zsl',
    ],
    [
      '알림: ${event::severity}',
      '1:1+4 text, 1:5+2 delimiter.zsl, 1:7+5 variable, 1:12+2 operator, 1:14+8 property, 1:22+1 delimiter.zsl',
    ],
    [
      '${FORMAT_NUM(1)} ${UNKNOWN(1)}',
      '1:1+2 delimiter.zsl, 1:3+10 function, 1:13+1 delimiter, 1:14+1 number, 1:15+1 delimiter, 1:16+1 delimiter.zsl, ' +
        '1:17+1 text, 1:18+2 delimiter.zsl, 1:20+7 variable, 1:27+1 delimiter, 1:28+1 number, 1:29+1 delimiter, 1:30+1 delimiter.zsl',
    ],
    [
      '${EXIST(event::tags)}',
      '1:1+2 delimiter.zsl, 1:3+5 function, 1:8+1 delimiter, 1:9+5 variable, 1:14+2 operator, 1:16+4 property, 1:20+1 delimiter, 1:21+1 delimiter.zsl',
    ],
    [
      '${FORMAT_NUM\n(1)}',
      '1:1+2 delimiter.zsl, 1:3+10 function, 2:1+1 delimiter, 2:2+1 number, 2:3+1 delimiter, 2:4+1 delimiter.zsl',
    ],
    [
      '${event::FORMAT_NUM}',
      '1:1+2 delimiter.zsl, 1:3+5 variable, 1:8+2 operator, 1:10+10 property, 1:20+1 delimiter.zsl',
    ],
    [
      "${event::'감시설정명'}",
      '1:1+2 delimiter.zsl, 1:3+5 variable, 1:8+2 operator, 1:10+7 string, 1:17+1 delimiter.zsl',
    ],
    [
      '${event::true} ${true}',
      '1:1+2 delimiter.zsl, 1:3+5 variable, 1:8+2 operator, 1:10+4 property, 1:14+1 delimiter.zsl, 1:15+1 text, 1:16+2 delimiter.zsl, 1:18+4 keyword, 1:22+1 delimiter.zsl',
    ],
    [
      '${true::a}',
      '1:1+2 delimiter.zsl, 1:3+4 variable, 1:7+2 operator, 1:9+1 property, 1:10+1 delimiter.zsl',
    ],
    ['${event::', '1:1+2 invalid, 1:3+5 variable, 1:8+2 operator'],
    [
      '${1 @@ @ 2}',
      '1:1+2 delimiter.zsl, 1:3+1 number, 1:5+2 invalid, 1:8+1 invalid, 1:10+1 number, 1:11+1 delimiter.zsl',
    ],
    [
      "${'a\\qb' + 1}",
      '1:1+2 delimiter.zsl, 1:3+6 string, 1:10+1 operator, 1:12+1 number, 1:13+1 delimiter.zsl',
    ],
    ['${14.\u0301}', '1:1+2 delimiter.zsl, 1:3+4 number, 1:7+1 delimiter.zsl'],
    [
      '${한글}',
      '1:1+2 delimiter.zsl, 1:3+1 variable, 1:4+1 variable, 1:5+1 delimiter.zsl',
    ],
    [
      "${'a\n\nb'}",
      '1:1+2 delimiter.zsl, 1:3+2 string, 3:1+2 string, 3:3+1 delimiter.zsl',
    ],
    [
      '😀 ${a::b}',
      '1:1+3 text, 1:4+2 delimiter.zsl, 1:6+1 variable, 1:7+2 operator, 1:9+1 property, 1:10+1 delimiter.zsl',
    ],
  ])('encodes semantic tokens for %j', async (source, expected) => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco)
    const { semantic } = active
    if (!semantic) throw new Error('Expected a semantic tokens provider')
    expect(
      decodeTokens(await provideTokens(semantic, source), semantic.getLegend()),
    ).toBe(expected)
  })

  it('replaces providers and only disposes the active registration', () => {
    const { monaco, active, events } = mockMonaco()
    const first = registerZslLanguage(monaco)
    const second = registerZslLanguage(monaco)

    expect(events).toEqual([
      'register zsl',
      'set Monarch zsl',
      'set semantic zsl',
      'dispose semantic',
      'set semantic zsl',
    ])
    expect(active.monarch).toBeDefined()
    expect(active.semantic).toBeDefined()
    events.length = 0
    first.dispose()
    first.dispose()
    expect(events).toEqual([])
    expect(active.monarch).toBeDefined()
    expect(active.semantic).toBeDefined()

    second.dispose()
    second.dispose()
    expect(events).toEqual(['dispose semantic'])
    expect(active.monarch).toBeDefined()
    expect(active.semantic).toBeUndefined()
    expect(monaco.languages.getLanguages()).toEqual([{ id: 'zsl' }])
  })

  it('honors the input length limit and cancellation', async () => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco, { zsl: new ZSL({ maxInputLength: 5 }) })
    const { semantic } = active
    if (!semantic) throw new Error('Expected a semantic tokens provider')

    expect(await provideTokens(semantic, '${1+2}')).toEqual({
      data: new Uint32Array(0),
    })
    expect(
      decodeTokens(
        await provideTokens(semantic, '${12}'),
        semantic.getLegend(),
      ),
    ).toBe('1:1+2 delimiter.zsl, 1:3+2 number, 1:5+1 delimiter.zsl')
    expect(await provideTokens(semantic, '${12}', true)).toBeNull()
  })

  it.each([
    ['a \\${b}', '1:1+7 text'],
    [
      '\\\\${a}',
      `1:1+2 text, 1:3+2 delimiter.zsl, 1:5+1 '', 1:6+1 delimiter.zsl`,
    ],
    ['\\\\\\${a}', '1:1+7 text'],
    [
      "${'}'} 뒤",
      `1:1+2 delimiter.zsl, 1:3+3 '', 1:6+1 delimiter.zsl, 1:7+2 text`,
    ],
  ])('tokenizes %j with Monaco Monarch', async (source, expected) => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco)
    const language = await active.monarch
    if (!language) throw new Error('Expected a Monarch tokens provider')
    expect(await tokenizeMonarch(source, language)).toBe(expected)
  })
})

async function tokenizeMonarch(
  source: string,
  language: languages.IMonarchLanguage,
) {
  // Monaco ships these internal ESM modules without declarations.
  const compilerPath =
    'monaco-editor/editor/standalone/common/monarch/monarchCompile.js'
  const lexerPath =
    'monaco-editor/editor/standalone/common/monarch/monarchLexer.js'
  const [compiler, lexer]: [unknown, unknown] = await Promise.all([
    import(compilerPath),
    import(lexerPath),
  ])
  if (
    !compiler ||
    typeof compiler !== 'object' ||
    !('compile' in compiler) ||
    typeof compiler.compile !== 'function' ||
    !lexer ||
    typeof lexer !== 'object' ||
    !('MonarchTokenizer' in lexer) ||
    typeof lexer.MonarchTokenizer !== 'function'
  ) {
    throw new Error('Expected the Monaco Monarch compiler and tokenizer')
  }

  const tokenizer: unknown = Reflect.construct(lexer.MonarchTokenizer, [
    { languageIdCodec: { encodeLanguageId: () => 1 } },
    {},
    'zsl',
    compiler.compile('zsl', language),
    {
      getValue: () => 20000,
      onDidChangeConfiguration: () => ({ dispose() {} }),
    },
  ])
  if (
    !tokenizer ||
    typeof tokenizer !== 'object' ||
    !('getInitialState' in tokenizer) ||
    typeof tokenizer.getInitialState !== 'function' ||
    !('tokenize' in tokenizer) ||
    typeof tokenizer.tokenize !== 'function' ||
    !('dispose' in tokenizer) ||
    typeof tokenizer.dispose !== 'function'
  ) {
    throw new Error('Expected a Monaco Monarch tokenizer instance')
  }

  try {
    const result: unknown = tokenizer.tokenize(
      source,
      false,
      tokenizer.getInitialState(),
    )
    if (
      !result ||
      typeof result !== 'object' ||
      !('tokens' in result) ||
      !Array.isArray(result.tokens)
    ) {
      throw new Error('Expected Monaco Monarch tokens')
    }
    const tokens = result.tokens.map((token: unknown) => {
      if (
        !token ||
        typeof token !== 'object' ||
        !('offset' in token) ||
        typeof token.offset !== 'number' ||
        !('type' in token) ||
        typeof token.type !== 'string'
      ) {
        throw new Error(
          'Expected a Monaco Monarch token with an offset and type',
        )
      }
      return { offset: token.offset, type: token.type }
    })
    return tokens
      .map(({ offset, type }, index) => {
        const end = tokens[index + 1]?.offset ?? source.length
        return `1:${offset + 1}+${end - offset} ${type || "''"}`
      })
      .join(', ')
  } finally {
    tokenizer.dispose()
  }
}
