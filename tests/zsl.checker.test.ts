import { describe, expect, it } from 'vitest'
import { checkExpression } from '../src/checker/index.js'
import { ZslValidationError } from '../src/exception/index.js'
import { parseExpression } from '../src/parser/index.js'

describe('checkExpression', () => {
  it.each([
    'FORMAT_NUM()',
    'FORMAT_NUM(1)',
    "FORMAT_NUM(1, '0', '0')",
    'NUM()',
    "DATE('a', 'b')",
  ])('reports an arity error for the entire %s call', (call) => {
    const prefix = 'true ? 1 : '
    const ast = parseExpression(prefix + call)
    const check = () => checkExpression(ast)

    expect(check).toThrow(ZslValidationError)
    expect(check).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start: prefix.length, end: prefix.length + call.length },
          }),
        ],
      }),
    )
  })

  it.each([
    { args: "'2026-11-27T05:30:00Z', 'yyyy-MM-dd'", actualArguments: 2 },
    {
      args: "'2026-11-27T05:30:00Z', 'yyyy-MM-dd', 'UTC', 'UTC'",
      actualArguments: 4,
    },
    { args: '0', actualArguments: 1, timeZone: 'Asia/Seoul' },
    {
      args: "0, 'HH:mm', 'UTC', 'UTC'",
      actualArguments: 4,
      timeZone: 'Asia/Seoul',
    },
  ])(
    'reports a FORMAT_DATE arity error for $args',
    ({ args, actualArguments, timeZone }) => {
      const prefix = 'true ? 1 : '
      const input = `${prefix}FORMAT_DATE(${args})`
      const minimumArguments = timeZone === undefined ? 3 : 2
      const count = minimumArguments === 3 ? '정확히 3개' : '2개 또는 3개'

      expect(() => checkExpression(parseExpression(input), timeZone)).toThrow(
        expect.objectContaining({
          code: 'INVALID_ARGUMENT_COUNT',
          functionName: 'FORMAT_DATE',
          expectedArguments: 3,
          minimumArguments,
          actualArguments,
          issues: [
            expect.objectContaining({
              kind: 'validation',
              message: `'FORMAT_DATE' 함수에는 인자가 ${count} 필요합니다.`,
              span: { start: prefix.length, end: input.length },
            }),
          ],
        }),
      )
    },
  )

  it.each(["0, 'HH:mm'", "0, 'HH:mm', 'UTC'"])(
    'accepts FORMAT_DATE(%s) with a default time zone',
    (args) => {
      const ast = parseExpression(`FORMAT_DATE(${args})`)

      expect(() => checkExpression(ast, 'Asia/Seoul')).not.toThrow()
    },
  )

  // 검사기는 단락 평가나 삼항 분기가 건너뛸 호출도 확인한다.
  // 여러 오류가 있으면 원문에서 먼저 시작하는 호출의 범위를 보고한다.
  it.each([
    { input: 'true || FORMAT_NUM()', first: 'FORMAT_NUM()' },
    { input: 'false && FORMAT_NUM()', first: 'FORMAT_NUM()' },
    { input: '1 ?? FORMAT_NUM()', first: 'FORMAT_NUM()' },
    { input: 'true ? 1 : FORMAT_NUM()', first: 'FORMAT_NUM()' },
    { input: 'false ? FORMAT_NUM() : 1', first: 'FORMAT_NUM()' },
    { input: 'FORMAT_NUM() + FORMAT_DATE()', first: 'FORMAT_NUM()' },
    { input: 'FORMAT_NUM() ? FORMAT_DATE() : 1', first: 'FORMAT_NUM()' },
    { input: 'true ? FORMAT_NUM() : FORMAT_DATE()', first: 'FORMAT_NUM()' },
    {
      input: 'FORMAT_NUM(FORMAT_DATE(), FORMAT_NUM())',
      first: 'FORMAT_DATE()',
    },
    {
      input: 'FORMAT_NUM(FORMAT_DATE())',
      first: 'FORMAT_NUM(FORMAT_DATE())',
    },
    {
      input: "FORMAT_NUM('event') + FORMAT_DATE()",
      first: "FORMAT_NUM('event')",
    },
    { input: 'event::(FORMAT_NUM())', first: 'FORMAT_NUM()' },
    {
      input: 'event::(FORMAT_NUM())::(FORMAT_DATE())',
      first: 'FORMAT_NUM()',
    },
    { input: 'event::(a::(FORMAT_DATE()))', first: 'FORMAT_DATE()' },
    { input: 'EXIST(event::(FORMAT_NUM()))', first: 'FORMAT_NUM()' },
    {
      input: 'false && EXIST(event::(FORMAT_NUM()))',
      first: 'FORMAT_NUM()',
    },
  ])('checks calls in source order in $input', ({ input, first }) => {
    const ast = parseExpression(input)
    const start = input.indexOf(first)
    const check = () => checkExpression(ast)
    expect(check).toThrow(ZslValidationError)
    expect(check).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({
            kind: 'validation',
            span: { start, end: start + first.length },
          }),
        ],
      }),
    )
  })

  // 안쪽 호출이 바깥 호출의 인자인 구조를 20,000단계 중첩한다.
  // 함수 이름과 인자 수가 유효하면 이 깊이에서도 검사를 마칠 수 있어야 한다.
  it('checks 20,000 nested FORMAT_NUM calls', () => {
    const depth = 20_000
    const input = `${'FORMAT_NUM('.repeat(depth)}1${", '0')".repeat(depth)}`

    expect(() => checkExpression(parseExpression(input))).not.toThrow()
  })
})
