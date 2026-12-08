import { describe, expect, it } from 'vitest'
import { ZSL, ZslInvalidSourceTypeError } from '../src/zsl/index.js'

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
