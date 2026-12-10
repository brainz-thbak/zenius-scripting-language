import { describe, expect, it } from 'vitest'
import {
  ZSL,
  type ZslCompletionItem,
  ZslInvalidSourceTypeError,
  type ZslSchema,
  zslFunctionSignatures,
} from '../src/zsl/index.js'

const schema: ZslSchema = [
  { name: 'event', fields: [{ name: 'severity' }, { name: '감시설정명' }] },
]
const allKeys = ['severity', "'감시설정명'"]

describe('ZSL path completion', () => {
  const zsl = new ZSL()

  it.each<
    [
      markedSource: string,
      texts: readonly string[],
      span?: readonly [number, number],
    ]
  >([
    ['${event::|', allKeys, [9, 9]],
    ["${event::'감|", ["'감시설정명'"], [9, 11]],
    ['${event::sev|', ['severity'], [9, 12]],
    ['${event::se|v}', ['severity'], [9, 12]],
    ["${event::'감|}", ["'감시설정명'"], [9, 11]],
    ['${event::감|', ["'감시설정명'"], [9, 10]],
    ['${event::SEV|', ['severity'], [9, 12]],
    ["${event::'감시설정명'|", []],
    ['${event::severity::|', []],
    ['${eve|', ['event::'], [2, 5]],
    ['${(event)::|', []],
    ['${event::(k)::|', []],
    ['${event:: sev|', []],
    ['${event ::|', []],
    ['${event:|:', []],
    ['${EXIST(event::|', allKeys, [15, 15]],
    ['${x ? event::| : 1}', allKeys, [13, 13]],
    ['${a} 텍|스트', []],
    ["${event::'감|시'}", ["'감시설정명'"], [9, 13]],
  ])('completes at the cursor in %s', (markedSource, texts, span) => {
    const offset = markedSource.indexOf('|')
    const source = markedSource.replace('|', '')
    const completion = zsl.complete(source, offset, { schema })
    const [start, end] = span ?? [offset, offset]

    expect(completion.span).toEqual({ start, end })
    expect(completion.items.map((item) => item.text)).toEqual(texts)
  })

  it('inserts string keys that evaluate to the original values', () => {
    const event = {
      "it's": 'apostrophe',
      'a\\b': 'backslash',
      'first\nsecond': 'line break',
      '\u0001': 'control character',
    }
    const source = '${event::}'
    const { items, span } = zsl.complete(source, 9, {
      schema: [
        { name: 'event', fields: Object.keys(event).map((name) => ({ name })) },
      ],
    })

    expect(items).toEqual([
      { kind: 'pathKey', key: "it's", text: "'it\\'s'" },
      { kind: 'pathKey', key: 'a\\b', text: "'a\\\\b'" },
      { kind: 'pathKey', key: 'first\nsecond', text: "'first\\nsecond'" },
    ])
    expect(
      items.map(({ text }) =>
        new ZSL()
          .compile(source.slice(0, span.start) + text + source.slice(span.end))
          .evaluate({ event }),
      ),
    ).toEqual(['apostrophe', 'backslash', 'line break'])
  })

  it('checks inputs and skips completion beyond the input length limit', () => {
    const source = '${event::'
    expect(() => Reflect.apply(zsl.complete, zsl, [42, 0])).toThrow(
      ZslInvalidSourceTypeError,
    )
    for (const offset of [0.5, -1, source.length + 1]) {
      expect(() => zsl.complete(source, offset)).toThrow(RangeError)
    }
    expect(
      new ZSL({ maxInputLength: 8 }).complete(source, 9, { schema }),
    ).toEqual({
      span: { start: 9, end: 9 },
      items: [],
    })
    expect(() =>
      Reflect.apply(zsl.complete, zsl, [
        source,
        9,
        { schema: [{ name: 'event', fields: [{ name: 42 }] }] },
      ]),
    ).toThrow(TypeError)
  })
})

describe('ZSL operand completion', () => {
  const zsl = new ZSL()
  const schema: ZslSchema = [
    { name: 'event', fields: [{ name: 'severity' }] },
    { name: 'count' },
    { name: '감시설정명' },
  ]
  const functions = (...names: string[]): ZslCompletionItem[] =>
    names.map((text) => ({ kind: 'function', text }))
  const event = { kind: 'pathKey', text: 'event::', key: 'event' } as const
  const count = { kind: 'pathKey', text: 'count::', key: 'count' } as const
  const audit = {
    kind: 'pathKey',
    text: "'감시설정명'::",
    key: '감시설정명',
  } as const
  const formats = functions('FORMAT_NUM', 'FORMAT_DATE')
  const countOptions = [count, ...functions('COUNT', 'CONTAINS')]
  const allOptions = [
    event,
    count,
    audit,
    ...formats,
    ...functions('NUM', 'DATE', 'EXIST', 'COUNT', 'JOIN', 'CONTAINS'),
  ]

  it.each<
    [
      markedSource: string,
      items: readonly ZslCompletionItem[],
      span?: readonly [number, number],
      withSchema?: boolean,
    ]
  >([
    ['${FOR|', formats, [2, 5], false],
    ['${for|', formats, [2, 5], false],
    ['${co|', countOptions, [2, 4]],
    ['${eve|', [event], [2, 5]],
    ['${감|', [audit], [2, 3]],
    ['${|', allOptions],
    ['${|FOR}', allOptions, [2, 5]],
    ['${CO|::level}', [{ ...count, text: 'count' }], [2, 4]],
    ['${EXIST(co|', [count], [8, 10]],
    ['${JOIN (co|', [count], [8, 10]],
    ['${JOIN(event::tags, CO|', countOptions, [20, 22]],
    ['${FOR| (1, 2)}', formats, [2, 5]],
    ['${FORMAT_NUM|(1)}', functions('FORMAT_NUM'), [2, 12]],
    ['${1 + |', allOptions],
    ['${1 + |}', allOptions],
    ['${true?event::level:CO|', countOptions, [20, 22]],
    ['${event:|', []],
    ['${event::a:|', []],
    ["${'FO|", []],
    ['${1FO|', []],
    ['${1 + | 2}', []],
    ['${event::CO|', []],
    ['FO|', []],
    ['${a}|', []],
  ])(
    'completes at the cursor in %s',
    (markedSource, items, span, withSchema = true) => {
      const offset = markedSource.indexOf('|')
      const source = markedSource.replace('|', '')
      const [start, end] = span ?? [offset, offset]

      expect(
        zsl.complete(source, offset, withSchema ? { schema } : undefined),
      ).toEqual({ span: { start, end }, items })
    },
  )

  it.each([
    ['${FOR|', undefined],
    ['${FORMAT_NUM|(1)}', functions('FORMAT_NUM')],
  ] as const)(
    'reads schema only where keys can be suggested in %s',
    (markedSource, items) => {
      const offset = markedSource.indexOf('|')
      const source = markedSource.replace('|', '')
      const complete = (): unknown =>
        Reflect.apply(zsl.complete, zsl, [source, offset, { schema: {} }])

      if (items === undefined) {
        expect(complete).toThrow(TypeError)
      } else {
        expect(complete()).toEqual({ span: { start: 2, end: 12 }, items })
      }
    },
  )

  it('inserts a top-level key that evaluates as a context path', () => {
    const source = '${감'
    const { span, items } = zsl.complete(source, 3, { schema })
    const [item] = items
    expect(item).toEqual(audit)
    const completed = `${source.slice(0, span.start)}${item.text}${source.slice(span.end)}x}`
    expect(
      zsl.compile(completed).evaluate({ 감시설정명: { x: 'context value' } }),
    ).toBe('context value')
  })
})

describe('ZSL signature help', () => {
  const zsl = new ZSL()

  it.each<[markedSource: string, expected?: readonly [string, number]]>([
    ['${FORMAT_NUM(event::count, |', ['FORMAT_NUM', 1]],
    ['${JOIN(event::tags, |', ['JOIN', 1]],
    ['${FORMAT_NUM(NUM(|', ['NUM', 0]],
    ['${FORMAT_NUM (|', ['FORMAT_NUM', 0]],
    ['${FORMAT_NUM(|)}', ['FORMAT_NUM', 0]],
    ["${JOIN(event::tags, ', |", ['JOIN', 1]],
    ['${FORMAT_NUM("a,b", |', ['FORMAT_NUM', 1]],
    ['${FORMAT_NUM((1 + |', ['FORMAT_NUM', 0]],
    ['${FORMAT_NUM(1, (2 |', ['FORMAT_NUM', 1]],
    ['${EXIST(event::(keys::|', ['EXIST', 0]],
    ['${FORMAT_NUM(NUM(1), |', ['FORMAT_NUM', 1]],
    ['${NUM(1, |', ['NUM', 1]],
    ['${num(|'],
    ['${event::NUM(|'],
    ['${event:: NUM(|'],
    ['${NUM(FOO(|'],
    ['${FORMAT_NUM(한NUM(|'],
    ['${NU|M(1)}'],
    ['${NUM|(1)}'],
    ['${NUM(1)|'],
    ['${NUM(1)} |'],
    ['NUM(|'],
    ['${|'],
    ['${NUM(1)} x ${FORMAT_NUM(|', ['FORMAT_NUM', 0]],
  ])('finds the enclosing call in %s', (markedSource, expected) => {
    const offset = markedSource.indexOf('|')
    const source = markedSource.replace('|', '')
    const help = zsl.signatureHelp(source, offset)
    expect(help && [help.signature.name, help.activeParameter]).toEqual(
      expected,
    )
  })

  it('validates the source and offset like complete', () => {
    expect(() => Reflect.apply(zsl.signatureHelp, zsl, [1, 0])).toThrow(
      ZslInvalidSourceTypeError,
    )
    expect(() => zsl.signatureHelp('', 1)).toThrow(RangeError)
  })

  it('returns undefined over the input length limit', () => {
    const limited = new ZSL({ maxInputLength: 5 })
    expect(limited.signatureHelp('${NUM(', 6)).toBeUndefined()
  })

  it('exposes the frozen signature table it returns', () => {
    expect(
      zslFunctionSignatures.map(({ name, parameters }) => [
        name,
        parameters.map((parameter) => parameter.name),
      ]),
    ).toEqual([
      ['FORMAT_NUM', ['number', 'pattern']],
      ['FORMAT_DATE', ['value', 'pattern', 'timeZone']],
      ['NUM', ['value']],
      ['DATE', ['value']],
      ['EXIST', ['path']],
      ['COUNT', ['path']],
      ['JOIN', ['path', 'separator']],
      ['CONTAINS', ['path', 'value']],
    ])
    expect(Object.isFrozen(zslFunctionSignatures)).toBe(true)
    for (const signature of zslFunctionSignatures) {
      expect(Object.isFrozen(signature)).toBe(true)
      expect(Object.isFrozen(signature.parameters)).toBe(true)
      for (const parameter of signature.parameters) {
        expect(Object.isFrozen(parameter)).toBe(true)
      }
    }
    expect(zsl.signatureHelp('${JOIN(', 7)?.signature).toBe(
      zslFunctionSignatures[6],
    )
  })
})
