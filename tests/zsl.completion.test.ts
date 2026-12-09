import { describe, expect, it } from 'vitest'
import {
  ZSL,
  ZslInvalidSourceTypeError,
  type ZslSchema,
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
    ['${eve|', []],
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
