import { describe, expect, it } from 'vitest'
import {
  ZSL,
  ZslInvalidSourceTypeError,
  type ZslSchema,
} from '../src/zsl/index.js'

const zsl = new ZSL()

function diagnostic(code: string, message: string, start: number, end: number) {
  return { code, message, span: { start, end } }
}

describe('ZSL.diagnose', () => {
  // ${ } 구간마다 첫 오류 하나를 원문 순서로 내고, 닫히지 않은 구간과 한도 초과도 예외 없이 진단으로 낸다.
  it.each([
    {
      source: '${1 +}',
      diagnostics: [
        diagnostic('MISSING_OPERAND', '피연산자가 필요합니다.', 5, 5),
      ],
    },
    { source: '${1 + 2}', diagnostics: [] },
    {
      source: "${FORMAT_DATE(event::occurredAt, 'HH:mm')}",
      diagnose: new ZSL({ timeZone: 'Asia/Seoul' }).diagnose,
      diagnostics: [],
    },
    {
      source: '${a} ${1 +} ${2 *}',
      diagnostics: [
        diagnostic(
          'MISSING_CALL_OPENING_PAREN',
          "함수 이름 뒤에 여는 괄호 '('가 필요합니다.",
          2,
          3,
        ),
        diagnostic('MISSING_OPERAND', '피연산자가 필요합니다.', 10, 10),
        diagnostic('MISSING_OPERAND', '피연산자가 필요합니다.', 17, 17),
      ],
    },
    {
      source: '결과: ${4 + 6',
      diagnostics: [
        diagnostic(
          'UNTERMINATED_TEMPLATE_EXPRESSION',
          "템플릿 표현식을 닫는 '}'가 없습니다.",
          4,
          11,
        ),
      ],
    },
    {
      source: '${NUM()}',
      diagnostics: [
        diagnostic(
          'INVALID_ARGUMENT_COUNT',
          "'NUM' 함수에는 인자가 정확히 1개 필요합니다.",
          2,
          7,
        ),
      ],
    },
    {
      source: '${1 +} 결과 ${4 + 6',
      diagnostics: [
        diagnostic('MISSING_OPERAND', '피연산자가 필요합니다.', 5, 5),
        diagnostic(
          'UNTERMINATED_TEMPLATE_EXPRESSION',
          "템플릿 표현식을 닫는 '}'가 없습니다.",
          10,
          17,
        ),
      ],
    },
    {
      source: '${NUM() + UNKNOWN()} ${a}',
      diagnostics: [
        diagnostic(
          'UNKNOWN_FUNCTION',
          "등록되지 않은 함수 'UNKNOWN'입니다.",
          10,
          17,
        ),
        diagnostic(
          'MISSING_CALL_OPENING_PAREN',
          "함수 이름 뒤에 여는 괄호 '('가 필요합니다.",
          23,
          24,
        ),
      ],
    },
    {
      source: '😀${1',
      diagnose: new ZSL({ maxInputLength: 3 }).diagnose,
      diagnostics: [
        diagnostic(
          'INPUT_LENGTH_LIMIT_EXCEEDED',
          '템플릿 원문의 길이가 최대 3 UTF-16 코드 단위를 초과했습니다.',
          3,
          5,
        ),
      ],
    },
  ])(
    'diagnoses $source',
    ({ source, diagnose = zsl.diagnose, diagnostics }) => {
      expect(diagnose(source)).toEqual(diagnostics)
    },
  )

  it('throws INVALID_SOURCE_TYPE for a non-string source', () => {
    expect(() => Reflect.apply(zsl.diagnose, zsl, [null])).toThrow(
      ZslInvalidSourceTypeError,
    )
  })
})

describe('ZSL.checkPaths', () => {
  const schema: ZslSchema = [
    { name: 'event', fields: [{ name: 'severity' }, { name: 'tags' }] },
  ]
  const unknownKey = (key: string, start: number, end: number) =>
    diagnostic(
      'UNKNOWN_PATH_KEY',
      `스키마에 없는 키 '${key}'입니다.`,
      start,
      end,
    )
  const depth = 20_000

  it.each<{
    name: string
    source: unknown
    schema?: unknown
    maxInputLength?: number
    timeZone?: string
    expected: ReturnType<typeof diagnostic>[] | (new () => Error)
  }>([
    {
      name: 'a misspelled key',
      source: '${event::sevrity}',
      expected: [unknownKey('sevrity', 9, 16)],
    },
    {
      name: 'a misspelled top-level key',
      source: '${evnt::severity}',
      expected: [unknownKey('evnt', 2, 6)],
    },
    { name: 'a known key', source: '${event::severity}', expected: [] },
    {
      name: 'a key below a field without fields',
      source: '${event::severity::x}',
      expected: [],
    },
    {
      name: 'an empty schema',
      source: '${event::severity}',
      schema: [],
      expected: [unknownKey('event', 2, 7)],
    },
    {
      name: 'no schema',
      source: '${event::sevrity}',
      schema: undefined,
      expected: [],
    },
    {
      name: 'a key that differs in case',
      source: '${event::Severity}',
      expected: [unknownKey('Severity', 9, 17)],
    },
    {
      name: 'an NFD segment for an NFC key',
      source: `\${event::'${'가'.normalize('NFD')}'}`,
      schema: [{ name: 'event', fields: [{ name: '가'.normalize('NFC') }] }],
      expected: [],
    },
    {
      name: 'a missing key inside EXIST',
      source: '${EXIST(event::asignee)}',
      expected: [unknownKey('asignee', 15, 22)],
    },
    {
      name: 'a missing key on the left of ??',
      source: "${event::asignee ?? 'x'}",
      expected: [unknownKey('asignee', 9, 16)],
    },
    {
      name: 'a missing key inside JOIN',
      source: "${JOIN(event::tagz, ',')}",
      expected: [unknownKey('tagz', 14, 18)],
    },
    {
      name: 'a missing key inside FORMAT_DATE with a default time zone',
      source: "${FORMAT_DATE(event::occurredAt, 'HH:mm')}",
      timeZone: 'Asia/Seoul',
      expected: [unknownKey('occurredAt', 21, 31)],
    },
    {
      name: 'two missing keys in source order',
      source: '${event::sevrity + event::cont}',
      expected: [unknownKey('sevrity', 9, 16), unknownKey('cont', 26, 30)],
    },
    {
      name: 'a missing key inside a computed segment',
      source: '${event::(event::feild)::x}',
      expected: [unknownKey('feild', 17, 22)],
    },
    {
      name: 'a segment with a check error before a valid one',
      source: '${NUM(event::typo, 0)} ${event::sevrity}',
      expected: [unknownKey('sevrity', 32, 39)],
    },
    {
      name: 'a missing key 20,000 calls deep',
      source: `\${${'FORMAT_NUM('.repeat(depth)}event::sevrity${", '0')".repeat(depth)}}`,
      maxInputLength: 400_000,
      expected: [
        unknownKey(
          'sevrity',
          2 + 'FORMAT_NUM('.length * depth + 'event::'.length,
          2 + 'FORMAT_NUM('.length * depth + 'event::sevrity'.length,
        ),
      ],
    },
    {
      name: 'a source over the length limit',
      source: '${event::sevrity}',
      maxInputLength: 5,
      expected: [],
    },
    {
      name: 'a non-string source',
      source: null,
      expected: ZslInvalidSourceTypeError,
    },
    {
      name: 'a malformed schema',
      source: '${event::severity}',
      schema: [{ name: 'event', fields: [{ name: 42 }] }],
      expected: TypeError,
    },
  ])('checks $name', ({ source, expected, ...row }) => {
    const { maxInputLength, timeZone } = row
    const { checkPaths } = new ZSL({ maxInputLength, timeZone })
    const check = () =>
      Reflect.apply(checkPaths, undefined, [
        source,
        'schema' in row ? row.schema : schema,
      ])

    if (typeof expected === 'function') {
      expect(check).toThrow(expected)
    } else {
      expect(check()).toEqual(expected)
    }
  })
})
