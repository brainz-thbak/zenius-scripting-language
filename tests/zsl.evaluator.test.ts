import { describe, expect, it, vi } from 'vitest'
import { evaluateExpression } from '../src/evaluator/index.js'
import {
  ZslInvalidArithmeticOperandTypeError,
  ZslInvalidNumberFormatError,
  ZslUnknownFunctionError,
  ZslValidationError,
} from '../src/exception/index.js'
import { parseExpression } from '../src/parser/index.js'
import { literalCases } from './zsl.literal-cases.js'

const overflowingProduct = `${'9'.repeat(308)} * 2`

describe('evaluateExpression', () => {
  it('rejects a directly supplied AST with an unregistered call', () => {
    expect(() =>
      evaluateExpression({
        kind: 'call',
        name: 'missing',
        args: [],
        span: { start: 0, end: 9 },
      }),
    ).toThrow(ZslUnknownFunctionError)
  })

  // 파싱한 리터럴과 연산을 평가해 값과 타입을 확인한다.
  // 연산자 우선순위, 왼쪽 결합, 단락 평가, null에서만 적용하는 기본값 규칙을 포함한다.
  it.each([
    ...literalCases,
    { name: 'addition', input: '1 + 2', expected: 3 },
    { name: 'string concatenation', input: "'건수 ' + 3", expected: '건수 3' },
    {
      name: 'addition before concatenation',
      input: "1 + 2 + '건'",
      expected: '3건',
    },
    {
      name: 'left-associative concatenation',
      input: "'건' + 1 + 2",
      expected: '건12',
    },
    {
      name: 'concatenation with null',
      input: "'값: ' + null",
      expected: '값: null',
    },
    {
      name: 'concatenation with a boolean',
      input: "'참: ' + true",
      expected: '참: true',
    },
    {
      name: 'concatenation with a small decimal',
      input: "'작은 값: ' + 0.0000001",
      expected: '작은 값: 0.0000001',
    },
    {
      name: 'concatenation with a right string',
      input: "true + 'a'",
      expected: 'truea',
    },
    {
      name: 'concatenation with a big integer',
      input: "'큰 값: ' + 9007199254740993",
      expected: '큰 값: 9007199254740993',
    },
    { name: 'subtraction', input: '7 - 3', expected: 4 },
    { name: 'negative integer', input: '-1', expected: -1 },
    { name: 'negative decimal', input: '-1.005', expected: -1.005 },
    {
      name: 'unary minus before multiplication',
      input: '-2 * 3',
      expected: -6,
    },
    { name: 'subtracting a negative', input: '1 - -2', expected: 3 },
    { name: 'negated group', input: '-(-1)', expected: 1 },
    {
      name: 'negative big integer',
      input: '-9007199254740993',
      expected: -9007199254740993n,
    },
    { name: 'multiplication', input: '3 * 4', expected: 12 },
    { name: 'division', input: '8 / 2', expected: 4 },
    { name: 'remainder', input: '7 % 3', expected: 1 },
    {
      name: 'remainder with a negative dividend',
      input: '-7 % 3',
      expected: -1,
    },
    { name: 'remainder with a negative divisor', input: '7 % -3', expected: 1 },
    { name: 'decimal remainder', input: '5.5 % 2', expected: 1.5 },
    {
      name: 'mixed integer remainder',
      input: '9007199254740993 % 10',
      expected: 3n,
    },
    { name: 'precedence', input: '1 + 2 * 3', expected: 7 },
    { name: 'parentheses', input: '(1 + 2) * 3', expected: 9 },
    { name: 'nested parentheses', input: '((1 + 2) * (3 + 4))', expected: 21 },
    { name: 'left-associative subtraction', input: '8 - 3 - 2', expected: 3 },
    { name: 'left-associative division', input: '8 / 4 / 2', expected: 1 },
    {
      name: 'equal multiplication and division precedence',
      input: '24 / 3 * 2',
      expected: 16,
    },
    { name: 'decimal division', input: '3 / 2', expected: 1.5 },
    {
      name: 'number-only addition outside the safe integer range',
      input: '9007199254740991 + 2',
      // 두 피연산자가 모두 number라 정확한 합 9007199254740993은
      // 표현 가능한 두 값의 중간에 있어 9007199254740992로 반올림된다.
      expected: 9007199254740992,
    },
    {
      name: 'mixed integer addition',
      input: '1 + 9007199254740993',
      expected: 9007199254740994n,
    },
    {
      name: 'subtraction of adjacent large integers',
      input: '9007199254740993 - 9007199254740992',
      expected: 1n,
    },
    {
      name: 'promotion of the represented number value',
      input: '1000000000000000100.0 - 1000000000000000100',
      expected: 28n,
    },
    {
      name: 'mixed integer multiplication',
      input: '9007199254740993 * 3',
      expected: 27021597764222979n,
    },
    {
      name: 'mixed exact integer division',
      input: '18014398509481986 / 2',
      expected: 9007199254740993n,
    },
    {
      name: 'mixed division with a remainder',
      input: '1 / 9007199254740993',
      expected: 1.1102230246251565e-16,
    },
    {
      name: 'arithmetic with a fractional operand',
      input: '9007199254740993 + 1.5',
      expected: 9007199254740994,
    },
    { name: 'subtraction below zero', input: '2 - 5', expected: -3 },
    { name: 'whitespace between tokens', input: '1\t+\r\n2', expected: 3 },
    { name: 'grouped string literal', input: '("event")', expected: 'event' },
    { name: 'ternary true', input: 'true ? 1 : 2', expected: 1 },
    { name: 'ternary false', input: 'false ? 1 : 2', expected: 2 },
    { name: 'logical and', input: 'true && false', expected: false },
    {
      name: 'AND can return a true right operand',
      input: 'true && true',
      expected: true,
    },
    { name: 'logical or', input: 'false || true', expected: true },
    {
      name: 'OR can return a false right operand',
      input: 'false || false',
      expected: false,
    },
    { name: 'null fallback', input: 'null ?? 10', expected: 10 },
    { name: 'zero is not null', input: '0 ?? 10', expected: 0 },
    { name: 'false is not null', input: 'false ?? 10', expected: false },
    { name: 'empty string is not null', input: "'' ?? 10", expected: '' },
    {
      name: 'nested true branch',
      input: 'true ? false ? 1 : 2 : 3',
      expected: 2,
    },
    {
      name: 'nested false branch',
      input: 'false ? 1 : true ? 2 : 3',
      expected: 2,
    },
    {
      name: 'ternaries associate to the right',
      input: 'true ? true : false ? 2 : 3',
      expected: true,
    },
    {
      name: 'arithmetic binds more tightly than OR',
      input: 'true || 1 + 2',
      expected: true,
    },
    {
      name: 'arithmetic binds more tightly than AND',
      input: 'false && 1 + 2',
      expected: false,
    },
    {
      name: 'AND binds more tightly than OR',
      input: 'true || false && false',
      expected: true,
    },
    {
      name: 'parentheses override logical precedence',
      input: '(true || false) && false',
      expected: false,
    },
    {
      name: 'OR binds more tightly than null coalescing',
      input: 'false ?? false || true',
      expected: false,
    },
    {
      name: 'AND binds more tightly than null coalescing',
      input: 'true ?? false && false',
      expected: true,
    },
    {
      name: 'null coalescing binds more tightly than ternary',
      input: 'false??true?1:2',
      expected: 2,
    },
    {
      name: 'skips invalid false branch',
      input: "true ? 'yes' : false + 1",
      expected: 'yes',
    },
    {
      name: 'skips invalid true branch',
      input: "false ? 1 / 0 : 'no'",
      expected: 'no',
    },
    {
      name: 'AND skips invalid right operand',
      input: 'false && 1',
      expected: false,
    },
    {
      name: 'OR skips invalid right operand',
      input: 'true || null',
      expected: true,
    },
    {
      name: 'null coalescing skips invalid fallback',
      input: '0 ?? (1 / 0)',
      expected: 0,
    },
  ])('evaluates $name', ({ input, expected }) => {
    expect(evaluateExpression(parseExpression(input))).toBe(expected)
  })

  it.each([
    { input: '1 + 2 >= 3 == true && true', expected: true },
    { input: "'5' == 5", expected: false },
    { input: "'5' != 5", expected: true },
    { input: "'5' == '5'", expected: true },
    { input: "'5' == '6'", expected: false },
    { input: '1 != 1', expected: false },
    { input: '1 != 2', expected: true },
    { input: 'true == 1', expected: false },
    { input: 'true == false', expected: false },
    { input: 'null != 0', expected: true },
    { input: '1 < 2', expected: true },
    { input: '2 < 2', expected: false },
    { input: '2 < 1', expected: false },
    { input: '1 <= 2', expected: true },
    { input: '2 <= 2', expected: true },
    { input: '3 <= 2', expected: false },
    { input: '3 > 2', expected: true },
    { input: '2 > 2', expected: false },
    { input: '2 > 3', expected: false },
    { input: '3 >= 2', expected: true },
    { input: '2 >= 2', expected: true },
    { input: '2 >= 3', expected: false },
    { input: '9007199254740992 == 9007199254740992.0', expected: true },
    { input: '9007199254740992 != 9007199254740992.0', expected: false },
    { input: '9007199254740993 == 9007199254740992.0', expected: false },
    { input: '9007199254740993 > 9007199254740992.0', expected: true },
    { input: '9007199254740992.0 < 9007199254740993', expected: true },
    { input: '1000000000000000100.0 > 1000000000000000100', expected: true },
    { input: '9007199254740993 - 9007199254740992 < 1.5', expected: true },
    { input: 'event::severity == null', expected: true },
    { input: '(event::severity ?? 0) >= 5', expected: false },
  ])('evaluates comparison $input', ({ input, expected }) => {
    expect(evaluateExpression(parseExpression(input))).toBe(expected)
  })

  // 왼쪽으로 깊어지는 덧셈 AST를 평가해 전체 연산의 합을 확인한다.
  // 호출 스택이 깊어지기 쉬운 구조에서 20,000개 연산을 끝까지 처리해야 한다.
  it('evaluates 20,000 left-associative additions', () => {
    const additions = 20_000
    const ast = parseExpression(`${'1+'.repeat(additions)}1`)

    expect(evaluateExpression(ast)).toBe(additions + 1)
  })

  // 각 삼항식의 조건 자리에 또 다른 삼항식을 넣어 분기를 선택하기 전부터 깊게 중첩시킨다.
  // 가장 안쪽 조건부터 바깥쪽까지 판정한 결과는 true다.
  it('evaluates 20,000 nested conditional conditions', () => {
    const depth = 20_000
    const input = `${'('.repeat(depth)}true${'?true:false)'.repeat(depth)}`

    expect(evaluateExpression(parseExpression(input))).toBe(true)
  })

  // 실제로 평가한 피연산자의 타입, 0으로 나누기, 유한 범위를 넘는 결과를 검사한다.
  // 오류의 진단 범위는 문제가 있는 피연산자나 연산 전체를 가리킨다.
  it.each([
    { input: '(null ?? 5) ? 1 : 2', span: { start: 0, end: 11 } },
    { input: '1 && (1 / 0)', span: { start: 0, end: 1 } },
    { input: 'null || true', span: { start: 0, end: 4 } },
    { input: 'true && (1 + 2)', span: { start: 8, end: 15 } },
    { input: "false || 'x'", span: { start: 9, end: 12 } },
    { input: 'true ? 1 / 0 : 2', span: { start: 11, end: 12 } },
    { input: 'false ? 1 : true + 1', span: { start: 12, end: 16 } },
    { input: 'null ?? (1 / 0)', span: { start: 13, end: 14 } },
    { input: 'true + 1', span: { start: 0, end: 4 } },
    { input: '1 + null', span: { start: 4, end: 8 } },
    { input: 'event::severity >= 5', span: { start: 0, end: 15 } },
    { input: "1 < ('5')", span: { start: 4, end: 9 } },
    { input: 'true > 0', span: { start: 0, end: 4 } },
    { input: '1 / (2 - 2)', span: { start: 4, end: 11 } },
    {
      input: overflowingProduct,
      span: { start: 0, end: overflowingProduct.length },
    },
  ])('reports a validation issue for $input', ({ input, span }) => {
    const ast = parseExpression(input)
    const evaluate = () => evaluateExpression(ast)
    expect(evaluate).toThrow(ZslValidationError)
    expect(evaluate).toThrow(
      expect.objectContaining({
        issues: [expect.objectContaining({ kind: 'validation', span })],
      }),
    )
  })

  // 단항 `-`의 피연산자가 숫자가 아니면 피연산자 범위에 산술 피연산자 타입 오류를 보고한다.
  it.each([
    { input: "-'a'", span: { start: 1, end: 4 } },
    { input: '-true', span: { start: 1, end: 5 } },
  ])('rejects a non-numeric unary operand in $input', ({ input, span }) => {
    const evaluate = () => evaluateExpression(parseExpression(input))
    expect(evaluate).toThrow(ZslInvalidArithmeticOperandTypeError)
    expect(evaluate).toThrow(
      expect.objectContaining({
        issues: [expect.objectContaining({ kind: 'validation', span })],
      }),
    )
  })
})

describe('path', () => {
  const context = {
    event: {
      severity: 6,
      source: { ip: '192.0.2.1' },
      'source ip': '198.51.100.1',
      null: 'null key',
      active: false,
      entry: null,
      entries: [{ count: 0 }],
    },
    keys: { severity: 'severity' },
    names: { key: 'severity' },
  }

  // 중첩 객체와 배열을 조회하고 표현식이 만든 문자열도 경로에 사용할 수 있는지 확인한다.
  // 조회할 수 없는 경로는 null이 되며, 단락 평가에서 건너뛴 경로는 결과에 영향을 주지 않는다.
  it.each([
    { input: 'event::severity', expected: 6 },
    { input: 'event::source::ip', expected: '192.0.2.1' },
    { input: "event::'source ip'", expected: '198.51.100.1' },
    { input: 'event::null', expected: 'null key' },
    { input: '4 + event::severity', expected: 10 },
    { input: '-event::severity', expected: -6 },
    { input: 'event::active', expected: false },
    { input: 'event::entry', expected: null },
    { input: "event::entries::'0'::count", expected: 0 },
    { input: 'event::entries::length', expected: 1 },
    { input: 'event::(keys::severity)', expected: 6 },
    { input: 'event::(keys::(names::key))', expected: 6 },
    { input: 'missing::key', expected: null },
    { input: "event::missing ?? 'fallback'", expected: 'fallback' },
    { input: 'event::severity::key', expected: null },
    { input: 'event::entry::key', expected: null },
    { input: 'false && event::(1)', expected: false },
    { input: 'true || event::(1)', expected: true },
    { input: '1 ?? event::(1)', expected: 1 },
    { input: 'true ? 1 : event::(1)', expected: 1 },
  ])('evaluates $input', ({ input, expected }) => {
    expect(evaluateExpression(parseExpression(input), context)).toBe(expected)
  })

  // 같은 AST를 컨텍스트 없이 평가한 뒤 서로 다른 두 컨텍스트로 재평가한다.
  // 컨텍스트 생략 시 결과는 null이고, 값을 전달하면 평가마다 그 값이 사용된다.
  it('evaluates the same AST with each supplied context', () => {
    const ast = parseExpression('event::severity')
    expect(evaluateExpression(ast)).toBeNull()
    expect(evaluateExpression(ast, context)).toBe(6)
    expect(evaluateExpression(ast, { event: { severity: 9 } })).toBe(9)
  })

  // 루트와 중첩 객체 모두에서 상속된 속성, undefined, 실제로 저장된 자체 데이터 속성을 구분한다.
  // 경로는 자체 데이터 속성의 값을 반환하고 상속되거나 정의되지 않은 값은 null로 처리한다.
  it('reads only own data properties at every path segment', () => {
    const data = Object.setPrototypeOf(
      {
        event: Object.setPrototypeOf(
          { ['__proto__']: 'own value', missing: undefined },
          { inherited: 'nested value' },
        ),
      },
      { inherited: { value: 'root value' } },
    )

    for (const input of [
      'inherited::value',
      'event::inherited',
      'event::constructor::name',
      'event::missing',
    ]) {
      expect(evaluateExpression(parseExpression(input), data)).toBeNull()
    }
    expect(evaluateExpression(parseExpression('event::__proto__'), data)).toBe(
      'own value',
    )
  })

  // 경로 중간과 끝에서 접근자 속성을 만나면 조회 결과는 null이어야 한다.
  // 반환값과 함께 루트와 중첩 객체의 getter 호출 횟수가 모두 0인지 확인한다.
  it('skips accessors without invoking their getters', () => {
    const getRootAccessor = vi.fn(() => 'root accessor value')
    const getFieldAccessor = vi.fn(() => 'field accessor value')
    const data = {
      get rootAccessor() {
        return getRootAccessor()
      },
      event: {
        get fieldAccessor() {
          return getFieldAccessor()
        },
      },
    }

    for (const input of [
      'rootAccessor::key',
      'event::fieldAccessor',
      'event::fieldAccessor::key',
    ]) {
      expect(evaluateExpression(parseExpression(input), data)).toBeNull()
    }
    expect(getRootAccessor).not.toHaveBeenCalled()
    expect(getFieldAccessor).not.toHaveBeenCalled()
  })

  it('resolves a canonically equivalent Unicode root key', () => {
    const key = '가'.normalize('NFD')
    const ast = parseExpression(`'${key}'::status`)

    expect(evaluateExpression(ast, { 가: { status: '완료' } })).toBe('완료')
  })

  it('resolves a non-enumerable Unicode array key in the middle of a path', () => {
    const entries = Object.defineProperty([], '가'.normalize('NFD'), {
      value: { status: '완료' },
    })
    const ast = parseExpression("entries::'가'::status")

    expect(evaluateExpression(ast, { entries })).toBe('완료')
  })

  it.each([
    {
      label: 'returns the exact match when equivalent keys coexist',
      event: { '\u00C5': '정확', '\u212B': '동등', 'A\u030A': '분해' },
      expected: '정확',
    },
    {
      label: 'returns the only canonically equivalent own key',
      event: { '\u212B': '동등' },
      expected: '동등',
    },
    {
      label: 'returns null when equivalent own keys collide',
      event: { '\u212B': '동등', 'A\u030A': '분해' },
      expected: null,
    },
    {
      label: 'ignores an inherited Unicode key',
      event: Object.setPrototypeOf({}, { '\u212B': '상속' }),
      expected: null,
    },
  ])('$label', ({ event, expected }) => {
    const ast = parseExpression("event::'Å'")

    expect(evaluateExpression(ast, { event })).toBe(expected)
  })

  it('skips Unicode accessors without invoking their getters', () => {
    const getter = vi.fn(() => '접근자')
    const ast = parseExpression("event::'Å'")
    const exactAccessor = Object.defineProperty(
      { '\u212B': '동등' },
      '\u00C5',
      { get: getter },
    )
    const equivalentAccessor = Object.defineProperty({}, '\u212B', {
      get: getter,
    })

    expect(evaluateExpression(ast, { event: exactAccessor })).toBeNull()
    expect(evaluateExpression(ast, { event: equivalentAccessor })).toBeNull()
    expect(getter).not.toHaveBeenCalled()
  })

  // 계산 구간의 타입 오류와 계산 구간 안에서 난 오류를 구분한다.
  // 진단은 괄호를 포함한 계산 구간 또는 그 안에서 평가가 실패한 위치를 가리킨다.
  // 앞 구간에서 경로를 조회할 수 없게 되어도 계산 구간은 평가한다.
  it.each([
    { input: 'event::(1 + 2)', source: '(1 + 2)' },
    { input: 'missing::(true)', source: '(true)' },
    { input: 'event::(1 / 0)', source: '0' },
  ])('reports a validation issue for $input', ({ input, source }) => {
    const start = input.indexOf(source)
    const ast = parseExpression(input)
    const evaluate = () => evaluateExpression(ast, context)
    expect(evaluate).toThrow(ZslValidationError)
    expect(evaluate).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + source.length },
          }),
        ],
      }),
    )
  })

  // 컨텍스트의 bigint는 크기와 관계없이 bigint로 반환하고 부호 반전도 bigint로 계산한다.
  it.each([
    { input: 'event::id', expected: 9007199254740993n },
    { input: 'event::delta', expected: 5n },
    { input: 'event::delta == 5', expected: true },
    { input: '-event::id', expected: -9007199254740993n },
  ])('returns a context bigint for $input', ({ input, expected }) => {
    const bigintContext = { event: { id: 9007199254740993n, delta: 5n } }
    expect(evaluateExpression(parseExpression(input), bigintContext)).toBe(
      expected,
    )
  })

  // 경로 끝의 값에는 문자열, 불리언, null, 유한한 숫자와 bigint만 허용한다.
  // 이 범위 밖의 값을 조회하면 경로 전체 범위에 INVALID_PATH_RESULT를 보고한다.
  it.each([
    { label: 'object', value: {} },
    { label: 'array', value: [] },
    { label: 'Date', value: new Date('2024-01-02T03:04:05.000Z') },
    { label: 'function', value: () => 1 },
    { label: 'symbol', value: Symbol() },
    { label: 'NaN', value: Number.NaN },
    { label: 'Infinity', value: Number.POSITIVE_INFINITY },
  ])('rejects a final $label value', ({ value }) => {
    const input = 'event::value'
    const ast = parseExpression(input)
    const evaluate = () => evaluateExpression(ast, { event: { value } })
    expect(evaluate).toThrow(ZslValidationError)
    expect(evaluate).toThrow(
      expect.objectContaining({
        code: 'INVALID_PATH_RESULT',
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start: 0, end: input.length },
          }),
        ],
      }),
    )
  })

  // 안쪽 경로의 결과를 바깥 경로의 계산 구간으로 사용해 20,000개의 경로를 연결한다.
  // 깊은 중첩에서도 각 계산 구간을 평가하고 최종 문자열을 반환해야 한다.
  it('evaluates 20,000 nested computed path segments', () => {
    const depth = 20_000
    const input = `${'event::('.repeat(depth)}'key'${')'.repeat(depth)}`
    const ast = parseExpression(input)

    expect(evaluateExpression(ast, { event: { key: 'key' } })).toBe('key')
  })
})

describe('EXIST', () => {
  it.each([
    { label: 'a stored number', event: { severity: 6 }, expected: true },
    { label: 'a stored null', event: { severity: null }, expected: true },
    { label: 'a stored false', event: { severity: false }, expected: true },
    { label: 'a stored zero', event: { severity: 0 }, expected: true },
    { label: 'a stored empty string', event: { severity: '' }, expected: true },
    { label: 'a missing property', event: {}, expected: false },
    {
      label: 'a property storing undefined',
      event: { severity: undefined },
      expected: false,
    },
  ])('checks existence for $label', ({ event, expected }) => {
    const ast = parseExpression('EXIST(event::severity)')

    expect(evaluateExpression(ast, { event })).toBe(expected)
  })

  it.each([
    { input: 'EXIST(event::source)', expected: true },
    { input: 'EXIST(event::source::ip)', expected: false },
  ])('evaluates $input for an empty source object', ({ input, expected }) => {
    const ast = parseExpression(input)

    expect(evaluateExpression(ast, { event: { source: {} } })).toBe(expected)
  })

  it('matches a canonically equivalent Unicode property name', () => {
    const ast = parseExpression("EXIST(event::'가')")
    const event = { ['가'.normalize('NFD')]: '완료' }

    expect(evaluateExpression(ast, { event })).toBe(true)
  })

  it('returns false for a final accessor without invoking its getter', () => {
    const getter = vi.fn(() => 6)
    const event = Object.defineProperty({}, 'severity', { get: getter })
    const ast = parseExpression('EXIST(event::severity)')

    expect(evaluateExpression(ast, { event })).toBe(false)
    expect(getter).not.toHaveBeenCalled()
  })

  it.each([
    { input: 'EXIST(event::(1))', span: { start: 13, end: 16 } },
    { input: 'EXIST(missing::nested::(1))', span: { start: 23, end: 26 } },
  ])(
    'reports an invalid computed key at its span in $input',
    ({ input, span }) => {
      const ast = parseExpression(input)

      expect(() => evaluateExpression(ast, { event: {} })).toThrow(
        expect.objectContaining({
          code: 'INVALID_PATH_KEY_TYPE',
          issues: [
            expect.objectContaining({
              kind: 'validation',
              span,
            }),
          ],
        }),
      )
    },
  )
})

describe('list operations', () => {
  const ips = { event: { ips: ['192.0.2.1', '192.0.2.2'] } }

  it.each([
    { input: 'COUNT(event::ips)', context: ips, expected: 2 },
    {
      input: "JOIN(event::ips, ', ')",
      context: ips,
      expected: '192.0.2.1, 192.0.2.2',
    },
    {
      input: "CONTAINS(event::ips, '192.0.2.2')",
      context: ips,
      expected: true,
    },
    {
      input: 'COUNT(event::ips)',
      context: { event: { ips: [] } },
      expected: 0,
    },
    {
      input: "JOIN(event::ips, ', ')",
      context: { event: { ips: [] } },
      expected: '',
    },
    {
      input: "JOIN(event::tags, '/')",
      context: { event: { tags: ['a', null, 1] } },
      expected: 'a/null/1',
    },
    {
      input: "CONTAINS(event::ids, '1')",
      context: { event: { ids: [1, 2] } },
      expected: false,
    },
    {
      input: 'CONTAINS(event::ids, 9007199254740993)',
      context: { event: { ids: [9007199254740993n] } },
      expected: true,
    },
    {
      input: 'COUNT(event::users)',
      context: { event: { users: [{ name: 'a' }] } },
      expected: 1,
    },
    {
      input: "JOIN(event::tags, '-')",
      // biome-ignore lint/suspicious/noSparseArray: 빈 칸은 null 항목으로 읽는다.
      context: { event: { tags: [, 'x'] } },
      expected: 'null-x',
    },
    {
      input: "EXIST(event::ips) ? JOIN(event::ips, ', ') : '-'",
      context: { event: {} },
      expected: '-',
    },
  ])('evaluates $input', ({ input, context, expected }) => {
    expect(evaluateExpression(parseExpression(input), context)).toBe(expected)
  })

  it.each([
    { label: 'a string', event: { ips: 'a' } },
    { label: 'a stored null', event: { ips: null } },
    { label: 'a missing property', event: {} },
  ])('reports INVALID_LIST_TARGET at the path for $label', ({ event }) => {
    const ast = parseExpression('COUNT(event::ips)')

    expect(() => evaluateExpression(ast, { event })).toThrow(
      expect.objectContaining({
        code: 'INVALID_LIST_TARGET',
        issues: [expect.objectContaining({ span: { start: 6, end: 16 } })],
      }),
    )
  })

  it.each([
    {
      input: "JOIN(event::items, ', ')",
      items: [{ name: 'a' }],
      index: 0,
      span: { start: 5, end: 17 },
    },
    {
      input: 'CONTAINS(event::items, 1)',
      items: [1, {}],
      index: 1,
      span: { start: 9, end: 21 },
    },
    {
      input: 'CONTAINS(event::items, 1)',
      items: [{}, 1],
      index: 0,
      span: { start: 9, end: 21 },
    },
  ])(
    'reports INVALID_LIST_ITEM at index $index for $input',
    ({ input, items, index, span }) => {
      const ast = parseExpression(input)

      expect(() => evaluateExpression(ast, { event: { items } })).toThrow(
        expect.objectContaining({
          code: 'INVALID_LIST_ITEM',
          index,
          issues: [expect.objectContaining({ span })],
        }),
      )
    },
  )

  it('reports a non-string JOIN separator at the argument', () => {
    const ast = parseExpression('JOIN(event::ips, 1)')

    expect(() => evaluateExpression(ast, ips)).toThrow(
      expect.objectContaining({
        code: 'INVALID_ARGUMENT_TYPE',
        functionName: 'JOIN',
        issues: [expect.objectContaining({ span: { start: 17, end: 18 } })],
      }),
    )
  })

  it.each([
    { label: 'a joined result', items: ['aaaa', 'bbbb'], limit: 7 },
    {
      label: 'an item before a later invalid item',
      items: ['AB', {}],
      limit: 1,
    },
  ])('stops JOIN at the output limit for $label', ({ items, limit }) => {
    const ast = parseExpression("JOIN(event::items, ', ')")

    expect(() => evaluateExpression(ast, { event: { items } }, limit)).toThrow(
      expect.objectContaining({ code: 'OUTPUT_LENGTH_LIMIT_EXCEEDED' }),
    )
  })

  it('skips accessor items without invoking their getters', () => {
    const getter = vi.fn(() => 'a')
    const items = Object.defineProperty(['x', 'y'], '0', { get: getter })
    const ast = parseExpression("JOIN(event::items, ',')")

    expect(evaluateExpression(ast, { event: { items } })).toBe('null,y')
    expect(getter).not.toHaveBeenCalled()
  })
})

describe('FORMAT_DATE', () => {
  const marchInstant = '2026-03-05T00:30:00Z'

  it.each([
    [marchInstant, 'MM월dd일 HH시mm분', 'Asia/Seoul', '03월05일 09시30분'],
    [marchInstant, 'M월 d일 H시 m분 s초', 'Asia/Seoul', '3월 5일 9시 30분 0초'],
    [
      '2026-11-27T05:30:00Z',
      'yyyy-MM-dd HH:mm',
      'Asia/Seoul',
      '2026-11-27 14:30',
    ],
    [
      '2026-11-27T23:30:45.12Z',
      'yyyy-MM-dd HH:mm:ss.SSS',
      'Asia/Seoul',
      '2026-11-28 08:30:45.120',
    ],
    [
      '2026-11-27T14:30:00+09:00',
      'yyyy-MM-dd HH:mm',
      'UTC',
      '2026-11-27 05:30',
    ],
    [
      '2026-01-01T23:30:00-03:30',
      'yyyy/MM/dd HH:mm',
      'UTC',
      '2026/01/02 03:00',
    ],
    [
      '2024-02-29T00:00:00.1Z',
      'yyyyMMdd HH:mm:ss.SSS',
      'UTC',
      '20240229 00:00:00.100',
    ],
    ['2026-03-08T06:59:00Z', 'HH:mm', 'America/New_York', '01:59'],
    ['2026-03-08T07:00:00Z', 'HH:mm', 'America/New_York', '03:00'],
    ['2026-07-01T12:00:00Z', 'HH:mm', 'us/eastern', '08:00'],
    ['2026-07-01T12:00:00Z', 'HH:mm', 'CET', '14:00'],
    ['2026-07-01T12:00:00Z', 'HH:mm', 'Etc/GMT+5', '07:00'],
    ['0000-01-01T00:00:00Z', 'yyyy-MM-dd', 'UTC', '0000-01-01'],
    ['0000-01-01T00:00:00+01:00', 'yyyy-MM-dd', 'UTC', '-0001-12-31'],
    ['9999-12-31T23:00:00Z', 'yyyy-MM-dd', 'Asia/Seoul', '10000-01-01'],
  ])('formats %s with %s in %s', (value, pattern, timeZone, expected) => {
    const input = `FORMAT_DATE('${value}', '${pattern}', '${timeZone}')`
    expect(evaluateExpression(parseExpression(input))).toBe(expected)
  })

  it.each([
    [`"yy''MM 'at' HH", 'Asia/Seoul'`, "26'03 at 09"],
    [`"yyyy 'MM''dd' HH", 'Asia/Seoul'`, "2026 MM'dd 09"],
    ["'HH:mm'", '09:30'],
    ["'HH:mm', 'UTC'", '00:30'],
  ])('formats %s with a default time zone', (args, expected) => {
    const ast = parseExpression(`FORMAT_DATE('${marchInstant}', ${args})`)

    expect(evaluateExpression(ast, {}, undefined, 'Asia/Seoul')).toBe(expected)
  })

  it.each([
    [0, false, 'INVALID_ARGUMENT_TYPE'],
    [1, false, 'INVALID_ARGUMENT_TYPE'],
    [2, null, 'INVALID_ARGUMENT_TYPE'],
    [0, '2026-02-29T05:30:00Z', 'INVALID_DATE_VALUE'],
    [0, '2026-04-31T05:30:00Z', 'INVALID_DATE_VALUE'],
    [0, '2026-11-27T05:30:00', 'INVALID_DATE_VALUE'],
    [0, '2026-11-27T05:30Z', 'INVALID_DATE_VALUE'],
    [0, '2026-11-27T24:00:00Z', 'INVALID_DATE_VALUE'],
    [0, '2026-11-27T05:30:60Z', 'INVALID_DATE_VALUE'],
    [0, '2026-11-27T05:30:00.1234Z', 'INVALID_DATE_VALUE'],
    [0, '2026-11-27T05:30:00+24:00', 'INVALID_DATE_VALUE'],
    [0, '2026-11-27T05:30:00+09:60', 'INVALID_DATE_VALUE'],
    [1, 'yyyy-WW', 'INVALID_DATE_FORMAT'],
    [1, 'yyyy-MM-ddTHH:mm', 'INVALID_DATE_FORMAT'],
    [1, '---', 'INVALID_DATE_FORMAT'],
    [1, '', 'INVALID_DATE_FORMAT'],
    [1, 'YYYY', 'INVALID_DATE_FORMAT'],
    [1, 'DD', 'INVALID_DATE_FORMAT'],
    [1, 'MMMM', 'INVALID_DATE_FORMAT'],
    [1, "'년", 'INVALID_DATE_FORMAT'],
    [1, '년', 'INVALID_DATE_FORMAT'],
    [2, 'Bad/Zone', 'INVALID_TIME_ZONE'],
    [2, '+09:00', 'INVALID_TIME_ZONE'],
    [2, 'PST', 'INVALID_TIME_ZONE'],
    [2, 'pst', 'INVALID_TIME_ZONE'],
    [2, 'CST', 'INVALID_TIME_ZONE'],
    [2, 'US/Pacific-New', 'INVALID_TIME_ZONE'],
    [2, 'SystemV/EST5', 'INVALID_TIME_ZONE'],
    [2, 'Asia/Kathmandu', 'INVALID_TIME_ZONE'],
  ])('reports argument %i with value %j as %s', (index, value, code) => {
    const args = ["'2026-11-27T05:30:00Z'", "'yyyy-MM-dd'", "'UTC'"]
    const argument = JSON.stringify(value)
    args[index] = argument
    const input = `FORMAT_DATE(${args.join(', ')})`
    const start =
      'FORMAT_DATE('.length +
      args.slice(0, index).reduce((length, arg) => length + arg.length + 2, 0)

    expect(() => evaluateExpression(parseExpression(input))).toThrow(
      expect.objectContaining({
        code,
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + argument.length },
          }),
        ],
      }),
    )
  })

  it('rejects null as an explicit time zone even with a default', () => {
    const input = `FORMAT_DATE('${marchInstant}', 'HH:mm', null)`
    const ast = parseExpression(input)
    const start = input.indexOf('null')

    expect(() => evaluateExpression(ast, {}, undefined, 'Asia/Seoul')).toThrow(
      expect.objectContaining({
        code: 'INVALID_ARGUMENT_TYPE',
        expectedType: 'string',
        issues: [expect.objectContaining({ span: { start, end: start + 4 } })],
      }),
    )
  })

  const format = "'yyyy-MM-dd HH:mm:ss.SSS', 'UTC'"

  it.each([
    ['1735542000000', format, '2024-12-30 07:00:00.000'],
    [
      "DATE('2024-12-30T07:00:00Z') + 86400000",
      format,
      '2024-12-31 07:00:00.000',
    ],
    ['-1.5', format, '1969-12-31 23:59:59.999'],
    ['8640000000000000', "'yyyy-MM-dd', 'UTC'", '275760-09-13'],
    ['-8640000000000000', "'yyyy-MM-dd', 'UTC'", '-271821-04-20'],
  ])('formats epoch milliseconds %s', (value, rest, expected) => {
    const input = `FORMAT_DATE(${value}, ${rest})`
    expect(evaluateExpression(parseExpression(input))).toBe(expected)
  })

  it('formats a bigint context value as epoch milliseconds', () => {
    const ast = parseExpression(`FORMAT_DATE(event::at, ${format})`)
    expect(evaluateExpression(ast, { event: { at: 1735542000000n } })).toBe(
      '2024-12-30 07:00:00.000',
    )
  })

  it.each([
    ['8640000000000001', { code: 'INVALID_DATE_VALUE' }],
    ['-8640000000000001', { code: 'INVALID_DATE_VALUE' }],
    ['9007199254740993', { code: 'INVALID_DATE_VALUE' }],
    [
      'null',
      { code: 'INVALID_ARGUMENT_TYPE', expectedType: 'string | number' },
    ],
    [
      'false',
      { code: 'INVALID_ARGUMENT_TYPE', expectedType: 'string | number' },
    ],
  ])('rejects %s as the first argument', (argument, error) => {
    const start = 'FORMAT_DATE('.length
    const input = `FORMAT_DATE(${argument}, ${format})`

    expect(() => evaluateExpression(parseExpression(input))).toThrow(
      expect.objectContaining({
        ...error,
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + argument.length },
          }),
        ],
      }),
    )
  })
})

describe('DATE', () => {
  it.each([
    ["DATE('2026-11-27T05:30:00Z')", 1795757400000],
    ["DATE('2026-11-27T05:30:00Z') == DATE('2026-11-27T14:30:00+09:00')", true],
    ["DATE('2026-11-27T06:00:00Z') - DATE('2026-11-27T05:30:00Z')", 1800000],
  ])('evaluates %s', (input, expected) => {
    expect(evaluateExpression(parseExpression(input))).toBe(expected)
  })

  it.each([
    ["'2026-02-29T05:30:00Z'", 'INVALID_DATE_VALUE'],
    ['1795757400000', 'INVALID_ARGUMENT_TYPE'],
    ['null', 'INVALID_ARGUMENT_TYPE'],
  ])('reports DATE(%s) as %s at the argument', (argument, code) => {
    const start = 'DATE('.length
    expect(() =>
      evaluateExpression(parseExpression(`DATE(${argument})`)),
    ).toThrow(
      expect.objectContaining({
        code,
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + argument.length },
          }),
        ],
      }),
    )
  })
})

describe('NUM', () => {
  it.each([
    ['42', 42],
    ['-5', -5],
    ['+5', 5],
    ['007', 7],
    ['1.5e3', 1500],
    ['1E-7', 0.0000001],
    [' 42\n', 42],
    ['9007199254740991', 9007199254740991],
    ['9007199254740992', 9007199254740992n],
    ['-9007199254740993', -9007199254740993n],
  ])('converts %j', (value, expected) => {
    expect(
      evaluateExpression(parseExpression(`NUM(${JSON.stringify(value)})`)),
    ).toBe(expected)
  })

  it.each([
    ['NUM(42)', {}, 42],
    ['NUM(event::n)', { event: { n: 9007199254740993n } }, 9007199254740993n],
    ["NUM('42') > 5", {}, true],
  ])('evaluates %s', (input, context, expected) => {
    expect(evaluateExpression(parseExpression(input), context)).toBe(expected)
  })

  it.each([
    ["'1,234'", 'INVALID_NUMBER_VALUE'],
    ["'1.'", 'INVALID_NUMBER_VALUE'],
    ["'.5'", 'INVALID_NUMBER_VALUE'],
    ["'0x10'", 'INVALID_NUMBER_VALUE'],
    ["'--5'", 'INVALID_NUMBER_VALUE'],
    ["''", 'INVALID_NUMBER_VALUE'],
    ["'  '", 'INVALID_NUMBER_VALUE'],
    ["'1e400'", 'INVALID_NUMBER_VALUE'],
    ["'Infinity'", 'INVALID_NUMBER_VALUE'],
    ['true', 'INVALID_ARGUMENT_TYPE'],
    ['null', 'INVALID_ARGUMENT_TYPE'],
  ])('reports NUM(%s) as %s at the argument', (argument, code) => {
    const start = 'NUM('.length
    expect(() =>
      evaluateExpression(parseExpression(`NUM(${argument})`)),
    ).toThrow(
      expect.objectContaining({
        code,
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + argument.length },
          }),
        ],
      }),
    )
  })
})

describe('FORMAT_NUM', () => {
  it.each([
    ['1234567890123.1', '# ????/????', '1234567890123    1/10  '],
    ['12345678901234.1', '# ???/???', '12345678901234   1/10 '],
  ])(
    'preserves the decimal remainder in %s with %s',
    (value, pattern, expected) => {
      const ast = parseExpression(
        `FORMAT_NUM(${value}, ${JSON.stringify(pattern)})`,
      )

      expect(evaluateExpression(ast)).toBe(expected)
    },
  )

  it.each([
    '',
    '0;0',
    '@',
    '[>0]0;[<0]0',
    '[Red]0',
    '"count "0',
    String.raw`0\!`,
    '0_)',
    '0*x',
    '00000-0000',
    '0é',
    '0\n',
    ' 0',
    '0 ',
    '# ##0.00',
    '#  ?/?',
    '# ? / ?',
    '#\t?/?',
    'MM/DD/YY',
    'hh:mm',
    'h:mm AM/PM',
    '[h]:mm',
    '[m]:ss',
    '[s]',
    '[$-ko-KR]#,##0.00',
    '[$-412]#,##0.00',
    '[$-0D00041E]#,##0.00',
    '[DBNum1]0',
    '표준',
    'G/표준',
    '$#,##0',
    '₩#,##0',
    '€#,##0',
    '0[$£-809]',
    '[$€-de-DE]#,##0.00',
    '[$USD-en-US]0',
    '[$-x-euro1]0',
    '0" ₩"',
    String.raw`0\$`,
    '0.0.0',
    '0.0,0',
    '0,,0',
    '?/',
    '?/02',
    'E+0',
    '0E+',
    '%0',
    '0%0',
    '0'.repeat(256),
  ])('rejects unsupported format %j at the pattern argument', (pattern) => {
    const argument = JSON.stringify(pattern)
    const input = `FORMAT_NUM(1234.5, ${argument})`
    const ast = parseExpression(input)
    const start = input.indexOf(argument)
    const evaluate = () => evaluateExpression(ast)

    expect(evaluate).toThrow(ZslInvalidNumberFormatError)
    expect(evaluate).toThrow(
      expect.objectContaining({
        code: 'INVALID_NUMBER_FORMAT',
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + argument.length },
          }),
        ],
      }),
    )
  })

  it.each([
    ['12200000', '#,###.0,', '12,200.0'],
    ['4.34', '# ???/???', '4  17/50 '],
    ['5.3', '# ?/?', '5 2/7'],
    ['0.667', '# ???/???', ' 665/997'],
    ['0.08', '# ?/?', '0    '],
    ['0', '#0.0E+0', '00.0E+0'],
    ['9007199254740993', 'General', '9007199254740993'],
    ['1234567', '#,##0', '1,234,567'],
    ['1234.5', '#,##0.00', '1,234.50'],
    ['12.5', '0.##', '12.5'],
    ['42', '0000', '0042'],
    ['1.005', '0.00', '1.01'],
    ['0 - 1.005', '0.00', '-1.01'],
    ['999.995', '#,##0.00', '1,000.00'],
    ['0 - 0.004', '0.00', '0.00'],
    ['9007199254740993', '#,##0', '9,007,199,254,740,993'],
    ['1234.56', '#,##0', '1,235'],
    ['12200000', '#,###', '12,200,000'],
    ['12200000', '0,000.00', '12,200,000.00'],
    ['12200000', '#,', '12200'],
    ['12200000', '0.0,,', '12.2'],
    ['0.285', '0.00%', '28.50%'],
    ['1234', '0%', '123400%'],
    ['0.0123', '0.0%%', '123.0%%'],
    ['12.34', '0.0E-00', '1.2E01'],
    ['0.0123', '0.0E-00', '1.2E-02'],
    ['999.95', '0.0E+00', '1.0E+03'],
    ['12200000', '0.00E+00', '1.22E+07'],
    ['4.34', '# ?/?', '4 1/3'],
    ['4.34', '# ?/2', '4 1/2'],
    ['8.9', '#.000', '8.900'],
    ['12', '#.0#', '12.0'],
    ['12', '.00', '12.00'],
    ['12', '0.', '12.'],
    ['12.5', 'General', '12.5'],
    ['1234.5', '#,##0.0?', '1,234.5 '],
  ])('formats %s with %s as %j', (value, pattern, expected) => {
    const ast = parseExpression(
      `FORMAT_NUM(${value}, ${JSON.stringify(pattern)})`,
    )

    expect(evaluateExpression(ast)).toBe(expected)
  })

  it.each([
    { input: "FORMAT_NUM(null, '0')", argument: 'null' },
    { input: "FORMAT_NUM('12', '0')", argument: "'12'" },
    {
      input: "FORMAT_NUM('2026-11-27T16:00:00Z', '0')",
      argument: "'2026-11-27T16:00:00Z'",
    },
    { input: 'FORMAT_NUM(1, 0)', argument: '0' },
  ])('reports an argument type error in $input', ({ input, argument }) => {
    const ast = parseExpression(input)
    const start = input.lastIndexOf(argument)

    expect(() => evaluateExpression(ast)).toThrow(
      expect.objectContaining({
        code: 'INVALID_ARGUMENT_TYPE',
        functionName: 'FORMAT_NUM',
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + argument.length },
          }),
        ],
      }),
    )
  })
})
