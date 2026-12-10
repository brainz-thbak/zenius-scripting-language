import type { IRange, languages } from 'monaco-editor'
import { describe, expect, it, vi } from 'vitest'
import { ZSL, type ZslCompletion, type ZslSchema } from '../src/zsl/index.js'
import {
  attachZsl,
  registerZslLanguage,
  type ZslMarkerModel,
  type ZslMarkerMonaco,
  type ZslMonaco,
} from '../src/zsl/monaco.js'

function mockMonaco() {
  const events: string[] = []
  const registered: languages.ILanguageExtensionPoint[] = []
  const active: {
    monarch?:
      | languages.IMonarchLanguage
      | PromiseLike<languages.IMonarchLanguage>
    semantic?: languages.DocumentSemanticTokensProvider
    completion?: languages.CompletionItemProvider
    signature?: languages.SignatureHelpProvider
  } = {}
  const completionEvents: string[] = []
  const signatureEvents: string[] = []
  const setModelMarkers = vi.fn<ZslMarkerMonaco['editor']['setModelMarkers']>()
  const monaco = {
    editor: { setModelMarkers },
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
      registerCompletionItemProvider(id, provider) {
        completionEvents.push(`set completion ${String(id)}`)
        active.completion = provider
        return {
          dispose() {
            completionEvents.push('dispose completion')
            delete active.completion
          },
        }
      },
      registerSignatureHelpProvider(id, provider) {
        signatureEvents.push(`set signature ${String(id)}`)
        active.signature = provider
        return {
          dispose() {
            signatureEvents.push('dispose signature')
            delete active.signature
          },
        }
      },
    },
  } satisfies ZslMonaco & ZslMarkerMonaco
  return {
    monaco,
    events,
    completionEvents,
    signatureEvents,
    active,
    setModelMarkers,
  }
}

let mockModelId = 0

function mockModel(source: string) {
  const uri = `inmemory://test/${++mockModelId}.zsl`
  let lineStarts: number[]
  let lines: string[]
  function setValue(value: string) {
    source = value
    lineStarts = [0]
    for (const eol of source.matchAll(/\r\n?|\n/g)) {
      lineStarts.push(eol.index + eol[0].length)
    }
    lines = source.split(/\r\n?|\n/)
  }
  setValue(source)
  const getLineMaxColumn = (line: number) => lines[line - 1].length + 1
  return {
    uri: { toString: () => uri },
    setValue,
    getValue: () => source,
    getValueLength: () => source.length,
    getOffsetAt: ({
      lineNumber,
      column,
    }: {
      lineNumber: number
      column: number
    }) => lineStarts[lineNumber - 1] + column - 1,
    getValueInRange({
      startLineNumber,
      startColumn,
      endLineNumber,
      endColumn,
    }: IRange) {
      return source.slice(
        lineStarts[startLineNumber - 1] + startColumn - 1,
        lineStarts[endLineNumber - 1] + endColumn - 1,
      )
    },
    getPositionAt(rawOffset: number) {
      const offset = Math.floor(Math.min(source.length, Math.max(0, rawOffset)))
      const i = lineStarts.findLastIndex((start) => start <= offset)
      return { lineNumber: i + 1, column: offset - lineStarts[i] + 1 }
    },
    getLineMaxColumn,
    validateRange(range: IRange): IRange {
      const { startLineNumber, startColumn, endLineNumber, endColumn } = range
      return {
        startLineNumber,
        startColumn: Math.min(startColumn, getLineMaxColumn(startLineNumber)),
        endLineNumber,
        endColumn: Math.min(endColumn, getLineMaxColumn(endLineNumber)),
      }
    },
  }
}

function mockEditor(model: ZslMarkerModel | null) {
  function event() {
    const listeners = new Set<() => void>()
    return {
      subscribe(listener: () => void) {
        listeners.add(listener)
        return {
          dispose() {
            listeners.delete(listener)
          },
        }
      },
      fire() {
        for (const listener of listeners) listener()
      },
      count: () => listeners.size,
    }
  }
  const contentChanges = event()
  const modelChanges = event()
  const disposal = event()
  return {
    getModel: () => model,
    onDidChangeModelContent: contentChanges.subscribe,
    onDidChangeModel: modelChanges.subscribe,
    onDidDispose: disposal.subscribe,
    fireContentChange: contentChanges.fire,
    setModel(next: ZslMarkerModel | null) {
      model = next
      modelChanges.fire()
    },
    dispose() {
      model = null
      disposal.fire()
    },
    subscriptionCounts: () => [
      contentChanges.count(),
      modelChanges.count(),
      disposal.count(),
    ],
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
    const { monaco, active, events, signatureEvents } = mockMonaco()
    const first = registerZslLanguage(monaco)
    const second = registerZslLanguage(monaco)

    expect(events).toEqual([
      'register zsl',
      'set Monarch zsl',
      'set semantic zsl',
      'dispose semantic',
      'set semantic zsl',
    ])
    expect(signatureEvents).toEqual([
      'set signature zsl',
      'dispose signature',
      'set signature zsl',
    ])
    expect(active.monarch).toBeDefined()
    expect(active.semantic).toBeDefined()
    events.length = 0
    signatureEvents.length = 0
    first.dispose()
    first.dispose()
    expect(events).toEqual([])
    expect(signatureEvents).toEqual([])
    expect(active.monarch).toBeDefined()
    expect(active.semantic).toBeDefined()
    expect(active.signature).toBeDefined()

    second.dispose()
    second.dispose()
    expect(events).toEqual(['dispose semantic'])
    expect(signatureEvents).toEqual(['dispose signature'])
    expect(active.monarch).toBeDefined()
    expect(active.semantic).toBeUndefined()
    expect(active.signature).toBeUndefined()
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

describe('attachZsl', () => {
  it('sets a zero-width diagnostic immediately and clears it on edit', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${1 +}')
    const editor = mockEditor(model)
    attachZsl(monaco, editor)

    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [
      {
        code: 'MISSING_OPERAND',
        message: new ZSL().diagnose('${1 +}')[0].message,
        severity: 8,
        startLineNumber: 1,
        startColumn: 6,
        endLineNumber: 1,
        endColumn: 6,
      },
    ])

    model.setValue('${1 + 2}')
    editor.fireContentChange()
    expect(setModelMarkers).toHaveBeenLastCalledWith(model, 'zsl', [])
  })

  it('clears markers and unsubscribes only once on disposal', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${1 +}')
    const editor = mockEditor(model)
    const handle = attachZsl(monaco, editor)
    setModelMarkers.mockClear()

    handle.dispose()
    handle.dispose()
    editor.fireContentChange()

    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [])
    expect(editor.subscriptionCounts()).toEqual([0, 0, 0])
  })

  it('clears the remembered model and unsubscribes when the editor is disposed', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${1 +}')
    const editor = mockEditor(model)
    attachZsl(monaco, editor)
    setModelMarkers.mockClear()

    editor.dispose()

    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [])
    expect(editor.subscriptionCounts()).toEqual([0, 0, 0])
  })

  it('subscribes without a model and updates markers when the model changes', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const editor = mockEditor(null)
    const first = mockModel('${1 +}')
    const second = mockModel('${}')
    attachZsl(monaco, editor)

    expect(setModelMarkers).not.toHaveBeenCalled()
    expect(editor.subscriptionCounts()).toEqual([1, 1, 1])

    editor.setModel(first)
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(first, 'zsl', [
      expect.objectContaining({ code: 'MISSING_OPERAND' }),
    ])

    setModelMarkers.mockClear()
    editor.setModel(second)
    expect(setModelMarkers).toHaveBeenCalledTimes(2)
    expect(setModelMarkers).toHaveBeenNthCalledWith(1, first, 'zsl', [])
    expect(setModelMarkers).toHaveBeenNthCalledWith(2, second, 'zsl', [
      expect.objectContaining({
        code: 'MISSING_OPERAND',
        startLineNumber: 1,
        startColumn: 3,
        endLineNumber: 1,
        endColumn: 3,
      }),
    ])
  })

  it('leaves a later connection’s markers on a transferred model', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${1 +}')
    const replacement = { ...mockModel('${}'), uri: { ...model.uri } }
    const first = attachZsl(monaco, mockEditor(model))
    const second = attachZsl(monaco, mockEditor(replacement))
    expect(setModelMarkers).toHaveBeenCalledTimes(2)
    setModelMarkers.mockClear()

    first.dispose()
    expect(setModelMarkers).not.toHaveBeenCalled()

    second.dispose()
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(
      replacement,
      'zsl',
      [],
    )
  })

  it('replaces a connection on the same editor and leaves its old handle inert', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${1 +}')
    const editor = mockEditor(model)
    const firstZsl = new ZSL()
    const secondZsl = new ZSL()
    const firstDiagnose = vi.spyOn(firstZsl, 'diagnose')
    const secondDiagnose = vi.spyOn(secondZsl, 'diagnose')
    const first = attachZsl(monaco, editor, { zsl: firstZsl })
    attachZsl(monaco, editor, { zsl: secondZsl })
    expect(editor.subscriptionCounts()).toEqual([1, 1, 1])
    firstDiagnose.mockClear()
    secondDiagnose.mockClear()
    setModelMarkers.mockClear()

    first.dispose()
    expect(setModelMarkers).not.toHaveBeenCalled()
    model.setValue('${1 + 2}')
    editor.fireContentChange()

    expect(firstDiagnose).not.toHaveBeenCalled()
    expect(secondDiagnose).toHaveBeenCalledExactlyOnceWith('${1 + 2}')
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [])
  })

  it('rethrows engine errors synchronously and cleans up a failed attachment', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${1 +}')
    const editor = mockEditor(model)
    const zsl = new ZSL()
    const error = new Error('Engine failed')
    const isEngineError = expect.toSatisfy(
      (thrown: unknown) => thrown === error,
    )
    const handle = attachZsl(monaco, editor, { zsl })
    const diagnose = vi.spyOn(zsl, 'diagnose').mockImplementationOnce(() => {
      throw error
    })
    setModelMarkers.mockClear()

    expect(editor.fireContentChange).toThrow(isEngineError)
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [])
    setModelMarkers.mockClear()

    model.setValue('${}')
    editor.fireContentChange()
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [
      expect.objectContaining({ code: 'MISSING_OPERAND' }),
    ])

    vi.spyOn(model, 'getValue').mockImplementationOnce(() => {
      throw error
    })
    setModelMarkers.mockClear()

    expect(editor.fireContentChange).toThrow(isEngineError)
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [])
    handle.dispose()
    setModelMarkers.mockClear()

    diagnose.mockImplementationOnce(() => {
      throw error
    })
    expect(() => attachZsl(monaco, editor, { zsl })).toThrow(isEngineError)
    expect(editor.subscriptionCounts()).toEqual([0, 0, 0])
    expect(setModelMarkers).not.toHaveBeenCalled()
  })

  it('reports the engine’s length-limit diagnostic without reading the source', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const source = '${1 + 2}'
    const model = mockModel(source)
    const getValue = vi.spyOn(model, 'getValue')
    const zsl = new ZSL({ maxInputLength: 5 })
    const [{ code, message, span }] = zsl.diagnose(source)
    const diagnose = vi.spyOn(zsl, 'diagnose')
    attachZsl(monaco, mockEditor(model), { zsl })

    expect(getValue).not.toHaveBeenCalled()
    expect(diagnose).not.toHaveBeenCalled()
    expect(code).toBe('INPUT_LENGTH_LIMIT_EXCEEDED')
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [
      {
        code,
        message,
        severity: 8,
        startLineNumber: 1,
        startColumn: span.start + 1,
        endLineNumber: 1,
        endColumn: span.end + 1,
      },
    ])
  })

  it('validates a range whose start falls inside CRLF', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('a\r\nb')
    expect(model.getPositionAt(2)).toEqual({ lineNumber: 1, column: 3 })

    attachZsl(monaco, mockEditor(model), {
      zsl: new ZSL({ maxInputLength: 2 }),
    })

    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [
      expect.objectContaining({
        startLineNumber: 1,
        startColumn: 2,
        endLineNumber: 2,
        endColumn: 2,
      }),
    ])
  })

  const pathSchema: ZslSchema = [
    { name: 'event', fields: [{ name: 'severity' }] },
  ]

  it('marks unknown schema paths as warnings beside errors', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${event::sevrity} ${1 +}')
    attachZsl(monaco, mockEditor(model), {
      getSchema: () => pathSchema,
      checkPaths: true,
    })

    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [
      expect.objectContaining({ code: 'MISSING_OPERAND', severity: 8 }),
      expect.objectContaining({
        code: 'UNKNOWN_PATH_KEY',
        severity: 4,
        startColumn: 10,
        endColumn: 17,
      }),
    ])
  })

  it('updates warnings on refresh until the connection is disposed', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${event::sevrity}')
    let schema = pathSchema
    const handle = attachZsl(monaco, mockEditor(model), {
      getSchema: () => schema,
      checkPaths: true,
    })
    setModelMarkers.mockClear()

    schema = [{ name: 'event', fields: [{ name: 'sevrity' }] }]
    handle.refresh()
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [])

    handle.dispose()
    setModelMarkers.mockClear()
    schema = pathSchema
    handle.refresh()
    expect(setModelMarkers).not.toHaveBeenCalled()
  })

  it('keeps markers for the source changed by getSchema during refresh', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${event::sevrity} ${1 +}')
    const editor = mockEditor(model)
    const getSchema = vi.fn(() => pathSchema)
    const handle = attachZsl(monaco, editor, { getSchema, checkPaths: true })
    getSchema.mockImplementationOnce(() => {
      model.setValue('${event::severity}')
      editor.fireContentChange()
      return pathSchema
    })

    handle.refresh()

    expect(setModelMarkers).toHaveBeenLastCalledWith(model, 'zsl', [])
  })

  it('keeps markers for the model set by getSchema during refresh', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${event::sevrity} ${1 +}')
    const other = mockModel('${event::missing}')
    const editor = mockEditor(model)
    const getSchema = vi.fn(() => pathSchema)
    const handle = attachZsl(monaco, editor, { getSchema, checkPaths: true })
    getSchema.mockImplementationOnce(() => {
      editor.setModel(other)
      vi.spyOn(model, 'getPositionAt').mockImplementation(() => {
        throw new Error('Model is disposed!')
      })
      return pathSchema
    })

    expect(handle.refresh).not.toThrow()
    expect(setModelMarkers).toHaveBeenLastCalledWith(other, 'zsl', [
      expect.objectContaining({ code: 'UNKNOWN_PATH_KEY', severity: 4 }),
    ])
  })

  it('keeps only error markers when getSchema throws after attaching', () => {
    const { monaco, setModelMarkers } = mockMonaco()
    const model = mockModel('${event::sevrity} ${1 +}')
    const editor = mockEditor(model)
    const error = new Error('Schema failed')
    const getSchema = vi.fn(() => pathSchema)
    attachZsl(monaco, editor, { getSchema, checkPaths: true })
    setModelMarkers.mockClear()
    getSchema.mockImplementation(() => {
      throw error
    })

    expect(editor.fireContentChange).toThrow(
      expect.toSatisfy((thrown: unknown) => thrown === error),
    )
    expect(setModelMarkers).toHaveBeenCalledExactlyOnceWith(model, 'zsl', [
      expect.objectContaining({ code: 'MISSING_OPERAND', severity: 8 }),
    ])
  })
})

describe('completion provider', () => {
  function provideCompletions(
    provider: languages.CompletionItemProvider | undefined,
    model: ReturnType<typeof mockModel>,
    offset: number,
    context: languages.CompletionContext = { triggerKind: 0 },
  ): unknown {
    if (!provider) throw new Error('Expected a completion provider')
    return Reflect.apply(provider.provideCompletionItems, provider, [
      model,
      model.getPositionAt(offset),
      context,
      { isCancellationRequested: false },
    ])
  }

  it('registers once, replaces on re-registration and disposes with the handle', () => {
    const { monaco, active, completionEvents } = mockMonaco()
    const first = registerZslLanguage(monaco)
    expect(completionEvents).toEqual(['set completion zsl'])
    expect(active.completion?.triggerCharacters).toEqual([':', "'", '"'])

    const second = registerZslLanguage(monaco)
    expect(completionEvents).toEqual([
      'set completion zsl',
      'dispose completion',
      'set completion zsl',
    ])
    first.dispose()
    expect(active.completion).toBeDefined()

    completionEvents.length = 0
    second.dispose()
    second.dispose()
    expect(completionEvents).toEqual(['dispose completion'])
    expect(active.completion).toBeUndefined()
  })

  it('reads each model’s current schema on every call', () => {
    const { monaco, active, completionEvents } = mockMonaco()
    const zsl = new ZSL()
    const complete = vi.spyOn(zsl, 'complete')
    registerZslLanguage(monaco, { zsl })
    const firstModel = mockModel('${event::')
    const secondModel = mockModel('${event::')
    let firstSchema: ZslSchema = [{ name: 'event', fields: [{ name: 'a' }] }]
    const secondSchema: ZslSchema = [{ name: 'other' }]
    attachZsl(monaco, mockEditor(firstModel), { getSchema: () => firstSchema })
    attachZsl(monaco, mockEditor(secondModel), {
      getSchema: () => secondSchema,
    })

    provideCompletions(active.completion, firstModel, 9)
    expect(complete).toHaveBeenLastCalledWith('${event::', 9, {
      schema: firstSchema,
    })

    firstSchema = [{ name: 'event', fields: [{ name: 'b' }] }]
    provideCompletions(active.completion, firstModel, 9)
    expect(complete).toHaveBeenLastCalledWith('${event::', 9, {
      schema: firstSchema,
    })

    provideCompletions(active.completion, secondModel, 9)
    expect(complete).toHaveBeenLastCalledWith('${event::', 9, {
      schema: secondSchema,
    })
    expect(completionEvents).toEqual(['set completion zsl'])
  })

  it('forgets a schema only for the connection that owns the model', () => {
    const { monaco, active } = mockMonaco()
    const zsl = new ZSL()
    const complete = vi.spyOn(zsl, 'complete')
    registerZslLanguage(monaco, { zsl })
    const model = mockModel('${event::')
    const other = mockModel('${event::')
    const firstSchema: ZslSchema = [{ name: 'first' }]
    const secondSchema: ZslSchema = [{ name: 'second' }]
    const secondEditor = mockEditor(model)
    const first = attachZsl(monaco, mockEditor(model), {
      getSchema: () => firstSchema,
    })
    const second = attachZsl(monaco, secondEditor, {
      getSchema: () => secondSchema,
    })

    first.dispose()
    provideCompletions(active.completion, model, 9)
    expect(complete).toHaveBeenLastCalledWith('${event::', 9, {
      schema: secondSchema,
    })

    secondEditor.setModel(other)
    provideCompletions(active.completion, model, 9)
    expect(complete).toHaveBeenLastCalledWith('${event::', 9, {
      schema: undefined,
    })
    provideCompletions(active.completion, other, 9)
    expect(complete).toHaveBeenLastCalledWith('${event::', 9, {
      schema: secondSchema,
    })

    second.dispose()
    provideCompletions(active.completion, other, 9)
    expect(complete).toHaveBeenLastCalledWith('${event::', 9, {
      schema: undefined,
    })
  })

  it('converts the engine’s span and items into one-range suggestions', () => {
    const { monaco, active } = mockMonaco()
    const zsl = new ZSL()
    const completion: ZslCompletion = {
      span: { start: 11, end: 14 },
      items: [{ kind: 'pathKey', text: 'severity', key: 'severity' }],
    }
    const complete = vi.spyOn(zsl, 'complete').mockReturnValue(completion)
    registerZslLanguage(monaco, { zsl })
    const model = mockModel('a\n${event::sev}')

    expect(provideCompletions(active.completion, model, 13)).toEqual({
      incomplete: true,
      suggestions: [
        {
          label: 'severity',
          insertText: 'severity',
          kind: 9,
          range: {
            startLineNumber: 2,
            startColumn: 10,
            endLineNumber: 2,
            endColumn: 13,
          },
          sortText: '0',
          filterText: 'se',
        },
      ],
    })
    expect(complete).toHaveBeenCalledExactlyOnceWith('a\n${event::sev}', 13, {
      schema: undefined,
    })
  })

  it('suggests function names without attaching the editor', () => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco)
    const model = mockModel('${FOR')

    expect(provideCompletions(active.completion, model, 5)).toMatchObject({
      suggestions: [
        { kind: 1, insertText: 'FORMAT_NUM' },
        { kind: 1, insertText: 'FORMAT_DATE' },
      ],
    })
  })

  it('skips schema and source reads when a single colon triggers completion', () => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco)
    const model = mockModel('${event:')
    const getValue = vi.spyOn(model, 'getValue')
    const getSchema = vi.fn(() => [])
    attachZsl(monaco, mockEditor(model), { getSchema })
    getValue.mockClear()

    expect(
      provideCompletions(active.completion, model, 8, {
        triggerKind: 1,
        triggerCharacter: ':',
      }),
    ).toEqual({ suggestions: [] })
    expect(getSchema).not.toHaveBeenCalled()
    expect(getValue).not.toHaveBeenCalled()
  })

  it('reopens suggestions after inserting a top-level key ending in ::', () => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco)
    const model = mockModel('${eve')
    attachZsl(monaco, mockEditor(model), {
      getSchema: () => [{ name: 'event' }],
    })

    expect(provideCompletions(active.completion, model, 5)).toMatchObject({
      suggestions: [
        {
          insertText: 'event::',
          command: { id: 'editor.action.triggerSuggest' },
        },
      ],
    })
  })

  it('skips the source over the length limit and rethrows getSchema errors', () => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco, { zsl: new ZSL({ maxInputLength: 5 }) })
    const longModel = mockModel('${event::')
    attachZsl(monaco, mockEditor(longModel), { getSchema: () => [] })
    const getValue = vi.spyOn(longModel, 'getValue')

    expect(provideCompletions(active.completion, longModel, 9)).toEqual({
      suggestions: [],
    })
    expect(getValue).not.toHaveBeenCalled()

    const error = new Error('Schema failed')
    registerZslLanguage(monaco)
    const model = mockModel('${event::')
    attachZsl(monaco, mockEditor(model), {
      getSchema() {
        throw error
      },
    })
    expect(() => provideCompletions(active.completion, model, 9)).toThrow(
      expect.toSatisfy((thrown: unknown) => thrown === error),
    )
  })
})

describe('signature help provider', () => {
  function provideSignatureHelp(
    provider: languages.SignatureHelpProvider | undefined,
    model: ReturnType<typeof mockModel>,
    offset: number,
  ): unknown {
    if (!provider) throw new Error('Expected a signature help provider')
    return Reflect.apply(provider.provideSignatureHelp, provider, [
      model,
      model.getPositionAt(offset),
      { isCancellationRequested: false },
      { triggerKind: 1, isRetrigger: false },
    ])
  }

  it('describes the enclosing call without attaching the editor', () => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco)
    const source = '${FORMAT_NUM(1, '

    expect(active.signature?.signatureHelpTriggerCharacters).toEqual(['(', ','])
    expect(active.signature?.signatureHelpRetriggerCharacters).toEqual([')'])
    expect(
      provideSignatureHelp(active.signature, mockModel(source), source.length),
    ).toEqual({
      value: {
        signatures: [
          {
            label: 'FORMAT_NUM(number, pattern)',
            documentation: '숫자를 지정한 서식의 문자열로 표시한다.',
            parameters: [
              { label: [11, 17], documentation: '유한한 number 또는 bigint.' },
              { label: [19, 26], documentation: '숫자 서식을 담은 문자열.' },
            ],
          },
        ],
        activeSignature: 0,
        activeParameter: 1,
      },
      dispose: expect.any(Function),
    })
  })

  it('returns null outside a call and over the length limit', () => {
    const { monaco, active } = mockMonaco()
    registerZslLanguage(monaco)
    expect(provideSignatureHelp(active.signature, mockModel('${a '), 4)).toBe(
      null,
    )

    registerZslLanguage(monaco, { zsl: new ZSL({ maxInputLength: 5 }) })
    const longModel = mockModel('${NUM(')
    const getValue = vi.spyOn(longModel, 'getValue')
    expect(provideSignatureHelp(active.signature, longModel, 6)).toBe(null)
    expect(getValue).not.toHaveBeenCalled()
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
