import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { SourceSpan } from '../src/ast/index.js'
import { callableNames, zslFunctionSignatures } from '../src/callable-names.js'
import {
  ZslConsecutiveUnaryOperatorError,
  ZslSyntaxError,
  ZslUnknownFunctionError,
} from '../src/exception/index.js'
import { readToken } from '../src/lexer/index.js'
import { parseExpression } from '../src/parser/index.js'
import { literalCases } from './zsl.literal-cases.js'

describe('readToken', () => {
  // 직전 토큰의 끝 오프셋에서 다음 읽기를 시작한다.
  // 공백은 건너뛰되 토큰 범위는 원문 위치를 유지하고 EOF는 원문 끝의 빈 범위를 사용한다.
  it('reads a single token at a time from source offsets', () => {
    const source = ' 4 false '
    const first = readToken(source)
    expect(first).toEqual({
      kind: 'literal',
      value: 4,
      span: { start: 1, end: 2 },
    })
    const second = readToken(source, first.span.end)
    expect(second).toEqual({
      kind: 'literal',
      value: false,
      span: { start: 3, end: 8 },
    })
    expect(readToken(source, second.span.end)).toEqual({
      kind: 'eof',
      span: { start: 9, end: 9 },
    })
  })

  // 연속 물음표에서는 ??를 먼저 하나의 토큰으로 읽는다.
  // 뒤에 남은 ?와 :는 별도 토큰으로 읽고 각각의 범위를 기록한다.
  it('reads null coalescing before a single question mark', () => {
    const source = ' ???:'
    expect(readToken(source)).toEqual({
      kind: 'operator',
      operator: '??',
      span: { start: 1, end: 3 },
    })
    expect(readToken(source, 3)).toEqual({
      kind: 'question',
      span: { start: 3, end: 4 },
    })
    expect(readToken(source, 4)).toEqual({
      kind: 'colon',
      span: { start: 4, end: 5 },
    })
  })

  it('reads the longest operator within the source limit', () => {
    expect(readToken('x<=y', 1, 2)).toEqual({
      kind: 'operator',
      operator: '<',
      span: { start: 1, end: 2 },
    })
  })

  // 공백을 사이에 둔 괄호와 연산자를 각각 한 글자 토큰으로 읽는다.
  // 토큰 범위는 입력 문자열에서 해당 기호가 있는 위치와 일치해야 한다.
  it('reads arithmetic operators and parentheses with their original ranges', () => {
    const source = '( + )'
    expect(readToken(source)).toEqual({
      kind: 'leftParen',
      span: { start: 0, end: 1 },
    })
    expect(readToken(source, 1)).toEqual({
      kind: 'operator',
      operator: '+',
      span: { start: 2, end: 3 },
    })
    expect(readToken(source, 3)).toEqual({
      kind: 'rightParen',
      span: { start: 4, end: 5 },
    })
  })
})

describe('parseExpression', () => {
  it('parses FORMAT_NUM as a builtin call', () => {
    expect(parseExpression("FORMAT_NUM(1234.5, '#,##0.00')")).toMatchObject({
      kind: 'call',
      name: 'FORMAT_NUM',
      args: [
        { kind: 'literal', value: 1234.5 },
        { kind: 'literal', value: '#,##0.00' },
      ],
    })
  })

  it('parses FORMAT_DATE as a builtin call with three arguments', () => {
    expect(
      parseExpression(
        "FORMAT_DATE('2026-11-27T05:30:00Z', 'yyyy-MM-dd', 'UTC')",
      ),
    ).toMatchObject({
      kind: 'call',
      name: 'FORMAT_DATE',
      args: [
        { kind: 'literal', value: '2026-11-27T05:30:00Z' },
        { kind: 'literal', value: 'yyyy-MM-dd' },
        { kind: 'literal', value: 'UTC' },
      ],
    })
  })

  it('names the same parameters as the call forms in the function docs', () => {
    const directory = new URL('../docs/functions/', import.meta.url)
    const forms = readdirSync(directory).map((file) => {
      const doc = readFileSync(new URL(file, directory), 'utf8')
      const [, name = file, parameters = ''] =
        /^## 호출 형식\n+```text\n([A-Z_]+)\(([^)]*)\)\n```/m.exec(doc) ?? []
      return [name, parameters.split(', ')]
    })

    expect(forms.sort()).toEqual(
      zslFunctionSignatures
        .map(({ name, parameters }) => [
          name,
          parameters.map((parameter) => parameter.name),
        ])
        .sort(),
    )
  })

  it('accepts every callable named in the EBNF and callable name table', () => {
    const spec = readFileSync(
      new URL('../spec/zsl.ebnf', import.meta.url),
      'utf8',
    )
    const rules = [
      ...spec.matchAll(
        /^(builtin function|exist|list operation)\s*=([^;]+);/gm,
      ),
    ]
    const names = rules.flatMap(([, , production]) =>
      Array.from(
        production.matchAll(/"([A-Za-z_][A-Za-z0-9_]*)"/g),
        ([, name]) => name,
      ),
    )

    expect(names.sort()).toEqual([...callableNames].sort())
    for (const name of names) {
      const rule = rules.find(([, , production]) =>
        production.includes(`"${name}"`),
      )?.[1]
      if (rule === 'builtin function') {
        expect(parseExpression(`${name}()`)).toMatchObject({
          kind: 'call',
          name,
        })
      } else if (rule === 'exist') {
        expect(parseExpression(`${name}(event::tags)`)).toMatchObject({
          kind: 'exist',
        })
      } else {
        const args = name === 'COUNT' ? 'event::tags' : "event::tags, ','"
        expect(parseExpression(`${name}(${args})`)).toMatchObject({
          kind: 'list',
          name,
        })
      }
    }
  })

  // 공통 리터럴 표의 원문을 파싱해 디코딩한 값과 전체 원문 범위를 가진 AST를 확인한다.
  it.each(literalCases)('parses $name', ({ input, expected }) => {
    expect(parseExpression(input)).toEqual({
      kind: 'literal',
      value: expected,
      span: { start: 0, end: input.length },
    })
  })

  // 이모지와 이스케이프의 해석 결과는 AST의 값에 들어간다.
  // 범위는 주변 공백을 제외하고 따옴표를 포함한 원문을 UTF-16 코드 단위로 잰다.
  it('measures the original literal in UTF-16 code units', () => {
    expect(parseExpression(" \t'😀\\n'\r\n")).toEqual({
      kind: 'literal',
      value: '😀\n',
      span: { start: 2, end: 8 },
    })
  })

  // 외부 호출의 인자에 이모지 문자열과 인자 없는 내부 호출을 넣는다.
  // 각 인자와 호출은 원문의 자기 범위를 가지며, 내부 호출의 인자 배열은 비어 있다.
  it('parses nested calls and an empty argument list with UTF-16 spans', () => {
    expect(parseExpression(" FORMAT_NUM ('😀', FORMAT_DATE()) ")).toEqual({
      kind: 'call',
      name: 'FORMAT_NUM',
      args: [
        { kind: 'literal', value: '😀', span: { start: 13, end: 17 } },
        {
          kind: 'call',
          name: 'FORMAT_DATE',
          args: [],
          span: { start: 19, end: 32 },
        },
      ],
      span: { start: 1, end: 33 },
    })
  })

  it('groups binary operators and nested conditionals within a call argument', () => {
    expect(
      parseExpression('FORMAT_NUM(1 + 2 * 3 ? FORMAT_DATE() : 4 ? 5 : 6, 7)'),
    ).toMatchObject({
      kind: 'call',
      name: 'FORMAT_NUM',
      args: [
        {
          kind: 'conditional',
          condition: {
            kind: 'binary',
            operator: '+',
            left: { kind: 'literal', value: 1 },
            right: { kind: 'binary', operator: '*' },
          },
          whenTrue: { kind: 'call', name: 'FORMAT_DATE', args: [] },
          whenFalse: {
            kind: 'conditional',
            condition: { kind: 'literal', value: 4 },
            whenTrue: { kind: 'literal', value: 5 },
            whenFalse: { kind: 'literal', value: 6 },
          },
        },
        { kind: 'literal', value: 7 },
      ],
    })
  })

  it.each([
    {
      input: 'FORMAT_NUM(1 + 2 3)',
      code: 'EXPECTED_ARGUMENT_DELIMITER',
      span: { start: 17, end: 18 },
    },
    {
      input: 'FORMAT_NUM(1 + 2,)',
      code: 'MISSING_OPERAND',
      span: { start: 17, end: 18 },
    },
    {
      input: 'FORMAT_NUM(1 + 2 ? 3, 4)',
      code: 'MISSING_CONDITIONAL_COLON',
      span: { start: 20, end: 21 },
    },
    {
      input: 'FORMAT_NUM((1 + 2, 3), 4)',
      code: 'MISSING_GROUP_CLOSING_PAREN',
      span: { start: 17, end: 18 },
    },
  ])('reports $code for $input', ({ input, code, span }) => {
    expect(() => parseExpression(input)).toThrow(
      expect.objectContaining({
        code,
        issues: [expect.objectContaining({ kind: 'syntax', span })],
      }),
    )
  })

  it.each([
    { name: 'unknown', input: 'unknown()' },
    { name: 'get', input: "get('event', 'severity')" },
    { name: 'GET2', input: "GET2('event', 'severity')" },
    { name: 'constructor', input: 'constructor()' },
    { name: 'toString', input: 'toString()' },
    { name: '__proto__', input: '__proto__()' },
    { name: 'fetch', input: 'fetch("/")' },
    { name: 'XMLHttpRequest', input: 'XMLHttpRequest()' },
    { name: 'dayjs', input: 'dayjs()' },
    { name: 'missing', input: "FORMAT_NUM('😀', missing())" },
    { name: 'GET', input: "GET('event', 'severity')" },
    { name: 'missing', input: 'true || missing()' },
  ])(
    'rejects an unregistered call in $input while parsing',
    ({ name, input }) => {
      const start = input.indexOf(name)
      const parse = () => parseExpression(input)

      expect(parse).toThrow(ZslSyntaxError)
      expect(parse).toThrow(ZslUnknownFunctionError)
      expect(parse).toThrow(
        expect.objectContaining({
          code: 'UNKNOWN_FUNCTION',
          functionName: name,
          issues: [
            expect.objectContaining({
              kind: 'syntax',
              span: { start, end: start + name.length },
            }),
          ],
        }),
      )
    },
  )

  // 괄호로 묶은 덧셈은 곱셈 AST의 왼쪽 피연산자가 된다.
  // 덧셈 범위에는 괄호가 포함되고, 리터럴 범위는 실제 숫자 위치를 가리킨다.
  it('groups parentheses before multiplication and includes them in the span', () => {
    expect(parseExpression(' (1 + 2) * 3 ')).toEqual({
      kind: 'binary',
      operator: '*',
      left: {
        kind: 'binary',
        operator: '+',
        left: { kind: 'literal', value: 1, span: { start: 2, end: 3 } },
        right: { kind: 'literal', value: 2, span: { start: 6, end: 7 } },
        span: { start: 1, end: 8 },
      },
      right: { kind: 'literal', value: 3, span: { start: 11, end: 12 } },
      span: { start: 1, end: 12 },
    })
  })

  // 숫자 리터럴 앞의 `-`도 unary 노드로 담고, 범위는 `-`부터 피연산자 끝까지다.
  it('parses a unary minus before a number literal as a unary node', () => {
    expect(parseExpression('-1')).toEqual({
      kind: 'unary',
      operator: '-',
      operand: { kind: 'literal', value: 1, span: { start: 1, end: 2 } },
      span: { start: 0, end: 2 },
    })
  })

  // 단항 `-`는 곱셈보다 먼저 묶이고, 이항 `-` 뒤의 단항 `-`는 오른쪽 피연산자가 된다.
  it.each([
    {
      input: '-2 * 3',
      expected: {
        kind: 'binary',
        operator: '*',
        left: {
          kind: 'unary',
          operator: '-',
          operand: { kind: 'literal', value: 2, span: { start: 1, end: 2 } },
          span: { start: 0, end: 2 },
        },
        right: { kind: 'literal', value: 3, span: { start: 5, end: 6 } },
        span: { start: 0, end: 6 },
      },
    },
    {
      input: '1 - -2',
      expected: {
        kind: 'binary',
        operator: '-',
        left: { kind: 'literal', value: 1, span: { start: 0, end: 1 } },
        right: {
          kind: 'unary',
          operator: '-',
          operand: { kind: 'literal', value: 2, span: { start: 5, end: 6 } },
          span: { start: 4, end: 6 },
        },
        span: { start: 0, end: 6 },
      },
    },
    {
      input: '-(-1)',
      expected: {
        kind: 'unary',
        operator: '-',
        operand: {
          kind: 'unary',
          operator: '-',
          operand: { kind: 'literal', value: 1, span: { start: 3, end: 4 } },
          span: { start: 1, end: 5 },
        },
        span: { start: 0, end: 5 },
      },
    },
  ])('groups the unary minus in $input', ({ input, expected }) => {
    expect(parseExpression(input)).toEqual(expected)
  })

  // 단항 연산자 바로 뒤의 단항 연산자는 두 번째 연산자 범위에 전용 오류를 보고한다.
  it.each([
    { input: '- -1', span: { start: 2, end: 3 } },
    { input: '--1', span: { start: 1, end: 2 } },
  ])('rejects consecutive unary operators in $input', ({ input, span }) => {
    expect(() => parseExpression(input)).toThrow(
      ZslConsecutiveUnaryOperatorError,
    )
    expect(() => parseExpression(input)).toThrow(
      expect.objectContaining({
        code: 'CONSECUTIVE_UNARY_OPERATOR',
        issues: [expect.objectContaining({ kind: 'syntax', span })],
      }),
    )
  })

  it('reports a missing operand after a lone unary minus', () => {
    expect(() => parseExpression('-')).toThrow(
      expect.objectContaining({
        code: 'MISSING_OPERAND',
        issues: [
          expect.objectContaining({
            kind: 'syntax',
            span: { start: 1, end: 1 },
          }),
        ],
      }),
    )
  })

  it.each([
    '*',
    '/',
    '+',
    '-',
    '<',
    '<=',
    '>',
    '>=',
    '==',
    '!=',
    '&&',
    '||',
    '??',
  ])('parses the %s binary operator without spaces', (operator) => {
    expect(parseExpression(`1${operator}2`)).toMatchObject({
      kind: 'binary',
      operator,
    })
  })

  it('groups arithmetic, ordering, equality and AND in precedence order', () => {
    expect(parseExpression('1 + 2 >= 3 == true && true')).toMatchObject({
      kind: 'binary',
      operator: '&&',
      left: {
        kind: 'binary',
        operator: '==',
        left: {
          kind: 'binary',
          operator: '>=',
          left: {
            kind: 'binary',
            operator: '+',
            left: { kind: 'literal', value: 1 },
            right: { kind: 'literal', value: 2 },
          },
          right: { kind: 'literal', value: 3 },
        },
        right: { kind: 'literal', value: true },
      },
      right: { kind: 'literal', value: true },
    })
  })

  it('groups higher-precedence operators to the right of lower-precedence ones', () => {
    expect(parseExpression('true && true == 3 <= 1 + 2')).toMatchObject({
      operator: '&&',
      right: {
        operator: '==',
        right: { operator: '<=', right: { operator: '+' } },
      },
    })
  })

  it.each([
    { input: '1<2<=3', inner: '<', outer: '<=' },
    { input: '1==1!=false', inner: '==', outer: '!=' },
  ])(
    'groups comparisons from the left in $input',
    ({ input, inner, outer }) => {
      expect(parseExpression(input)).toMatchObject({
        kind: 'binary',
        operator: outer,
        left: { kind: 'binary', operator: inner },
        right: { kind: 'literal' },
      })
    },
  )

  // %는 *, /와 같은 우선순위로 묶이고 같은 우선순위끼리는 왼쪽부터 묶인다.
  it.each([
    { input: '1 + 7 % 3', operator: '+', right: { operator: '%' } },
    { input: '12 / 4 % 3', operator: '%', left: { operator: '/' } },
    { input: '14 % 4 / 2', operator: '/', left: { operator: '%' } },
  ])('groups the remainder operator in $input', ({ input, ...expected }) => {
    expect(parseExpression(input)).toMatchObject({
      kind: 'binary',
      ...expected,
    })
  })

  // 같은 연산자가 반복되면 왼쪽 두 항을 먼저 묶어 바깥 노드의 왼쪽에 둔다.
  // &&, ||, ??가 각각 이 결합 규칙을 따르는지 AST 모양으로 확인한다.
  it.each([
    { input: 'true && false && true', operator: '&&' },
    { input: 'true || false || true', operator: '||' },
    { input: 'null ?? null ?? 1', operator: '??' },
  ])(
    'groups repeated $operator operators from the left',
    ({ input, operator }) => {
      expect(parseExpression(input)).toMatchObject({
        kind: 'binary',
        operator,
        left: { kind: 'binary', operator },
        right: { kind: 'literal' },
      })
    },
  )

  // 삼항식 전체 범위는 바깥 괄호까지 포함한다.
  // 조건과 두 분기는 각각의 리터럴이 놓인 범위를 유지해야 한다.
  it('keeps branch spans inside a grouped conditional', () => {
    expect(parseExpression(' (true ? 1 : 2) ')).toEqual({
      kind: 'conditional',
      condition: { kind: 'literal', value: true, span: { start: 2, end: 6 } },
      whenTrue: { kind: 'literal', value: 1, span: { start: 9, end: 10 } },
      whenFalse: { kind: 'literal', value: 2, span: { start: 13, end: 14 } },
      span: { start: 1, end: 15 },
    })
  })

  // 하나의 리터럴을 괄호 20,000쌍으로 감싸 파싱한다.
  // 깊은 중첩에서도 리터럴 값과 가장 바깥 괄호까지 포함하는 범위가 유지된다.
  it('parses 20,000 nested groups and keeps the full source range', () => {
    const depth = 20_000
    const input = `${'('.repeat(depth)}1${')'.repeat(depth)}`

    expect(parseExpression(input)).toEqual({
      kind: 'literal',
      value: 1,
      span: { start: 0, end: input.length },
    })
  })

  // 이름, 문자열, null, 계산 구간을 하나의 path 노드에 차례로 담는다.
  // 문자열과 null 구간은 키 이름을 담고, 계산 구간의 범위는 괄호를 포함한다.
  it('parses every path segment kind into one path node', () => {
    expect(
      parseExpression("event::severity::'source ip'::null::(keys::field)"),
    ).toEqual({
      kind: 'path',
      segments: [
        { kind: 'name', name: 'event', span: { start: 0, end: 5 } },
        { kind: 'name', name: 'severity', span: { start: 7, end: 15 } },
        { kind: 'name', name: 'source ip', span: { start: 17, end: 28 } },
        { kind: 'name', name: 'null', span: { start: 30, end: 34 } },
        {
          kind: 'computed',
          expression: {
            kind: 'path',
            segments: [
              { kind: 'name', name: 'keys', span: { start: 37, end: 41 } },
              { kind: 'name', name: 'field', span: { start: 43, end: 48 } },
            ],
            span: { start: 37, end: 48 },
          },
          span: { start: 36, end: 49 },
        },
      ],
      span: { start: 0, end: 49 },
    })
  })

  it('parses EXIST with a path as an exist node', () => {
    expect(parseExpression('EXIST(event::severity)')).toEqual({
      kind: 'exist',
      path: {
        kind: 'path',
        segments: [
          { kind: 'name', name: 'event', span: { start: 6, end: 11 } },
          { kind: 'name', name: 'severity', span: { start: 13, end: 21 } },
        ],
        span: { start: 6, end: 21 },
      },
      span: { start: 0, end: 22 },
    })
  })

  it('parses a list operation with a path and its remaining argument', () => {
    expect(parseExpression("JOIN(event::ips, ', ')")).toEqual({
      kind: 'list',
      name: 'JOIN',
      path: {
        kind: 'path',
        segments: [
          { kind: 'name', name: 'event', span: { start: 5, end: 10 } },
          { kind: 'name', name: 'ips', span: { start: 12, end: 15 } },
        ],
        span: { start: 5, end: 15 },
      },
      args: [{ kind: 'literal', value: ', ', span: { start: 17, end: 21 } }],
      span: { start: 0, end: 22 },
    })
    expect(parseExpression('COUNT(event::ips)')).toMatchObject({
      kind: 'list',
      name: 'COUNT',
      args: [],
    })
  })

  it.each([
    {
      input: "COUNT('a')",
      code: 'EXPECTED_PATH_ARGUMENT',
      span: { start: 6, end: 9 },
    },
    {
      input: "JOIN((event::ips), ', ')",
      code: 'EXPECTED_PATH_ARGUMENT',
      span: { start: 5, end: 17 },
    },
    {
      input: "JOIN('x')",
      code: 'EXPECTED_PATH_ARGUMENT',
      span: { start: 5, end: 8 },
    },
    {
      input: 'COUNT()',
      code: 'INVALID_ARGUMENT_COUNT',
      span: { start: 0, end: 7 },
    },
    {
      input: 'JOIN(event::ips)',
      code: 'INVALID_ARGUMENT_COUNT',
      span: { start: 0, end: 16 },
    },
    {
      input: "CONTAINS(event::ips, 'a', 'b')",
      code: 'INVALID_ARGUMENT_COUNT',
      span: { start: 0, end: 30 },
    },
  ])('reports $code for list operation $input', ({ input, code, span }) => {
    expect(() => parseExpression(input)).toThrow(
      expect.objectContaining({
        code,
        issues: [expect.objectContaining({ span })],
      }),
    )
  })

  // 경로는 단항 -보다 먼저 묶이고, 렉서는 ::를 조건 연산자의 :와 구분한다.
  it('binds a path before unary minus and next to a conditional colon', () => {
    expect(parseExpression('-event::delta * 2')).toMatchObject({
      kind: 'binary',
      operator: '*',
      left: { kind: 'unary', operand: { kind: 'path' } },
    })
    expect(parseExpression('true ? event::a : b::c')).toMatchObject({
      kind: 'conditional',
      whenTrue: { kind: 'path', span: { start: 7, end: 15 } },
      whenFalse: { kind: 'path', span: { start: 18, end: 22 } },
    })
  })

  it.each([
    {
      input: 'event::0',
      code: 'EXPECTED_PATH_SEGMENT',
      span: { start: 7, end: 8 },
    },
    {
      input: 'event::',
      code: 'EXPECTED_PATH_SEGMENT',
      span: { start: 5, end: 7 },
    },
    {
      input: 'event :: a',
      code: 'EXPECTED_PATH_SEGMENT',
      span: { start: 6, end: 8 },
    },
    {
      input: 'event:: a',
      code: 'EXPECTED_PATH_SEGMENT',
      span: { start: 5, end: 7 },
    },
    {
      input: 'event ::a',
      code: 'EXPECTED_PATH_SEGMENT',
      span: { start: 6, end: 8 },
    },
    {
      input: "EXIST('event', 'ip')",
      code: 'EXPECTED_PATH_ARGUMENT',
      span: { start: 6, end: 13 },
    },
    {
      input: 'EXIST()',
      code: 'EXPECTED_PATH_ARGUMENT',
      span: { start: 0, end: 7 },
    },
    {
      input: 'EXIST(a::b, c::d)',
      code: 'EXPECTED_PATH_ARGUMENT',
      span: { start: 12, end: 16 },
    },
    {
      input: 'EXIST((a::b))',
      code: 'EXPECTED_PATH_ARGUMENT',
      span: { start: 6, end: 12 },
    },
  ])('reports $code for path input $input', ({ input, code, span }) => {
    const parse = () => parseExpression(input)
    expect(parse).toThrow(ZslSyntaxError)
    expect(parse).toThrow(
      expect.objectContaining({
        code,
        issues: [expect.objectContaining({ kind: 'syntax', span })],
      }),
    )
  })

  // 불완전한 표현식, 잘못된 구분자, ZSL 문법 범위 밖의 구문은 문법 오류가 된다.
  // 범위를 명시한 사례에서는 오류 위치의 UTF-16 오프셋도 확인한다.
  it.each<{ name: string; input: string; span?: SourceSpan }>([
    { name: 'empty', input: '', span: { start: 0, end: 0 } },
    { name: 'whitespace only', input: ' \t\r\n', span: { start: 4, end: 4 } },
    { name: 'adjacent literals', input: '4 5', span: { start: 2, end: 3 } },
    { name: 'unclosed string', input: "'event", span: { start: 0, end: 6 } },
    { name: 'unclosed escape', input: "'event\\", span: { start: 0, end: 7 } },
    {
      name: 'unsupported string escape',
      input: "'\\q'",
      span: { start: 1, end: 3 },
    },
    { name: 'missing integer part', input: '.5', span: { start: 0, end: 1 } },
    {
      name: 'missing fractional part',
      input: '4.',
      span: { start: 1, end: 2 },
    },
    { name: 'unclosed group', input: '(1 + 2', span: { start: 6, end: 6 } },
    { name: 'missing operand', input: '1 +', span: { start: 3, end: 3 } },
    {
      name: 'missing comparison operand',
      input: '1 >=',
      span: { start: 4, end: 4 },
    },
    { name: 'empty group', input: '()', span: { start: 1, end: 2 } },
    {
      name: 'operator in place of an operand',
      input: '1 + * 2',
      span: { start: 4, end: 5 },
    },
    {
      name: 'unmatched closing parenthesis',
      input: '1 + 2)',
      span: { start: 5, end: 6 },
    },
    {
      name: 'adjacent literals in a group',
      input: '(1 2)',
      span: { start: 3, end: 4 },
    },
    { name: 'missing colon', input: 'true ? 1', span: { start: 8, end: 8 } },
    {
      name: 'missing true branch',
      input: 'true ? : 2',
      span: { start: 7, end: 8 },
    },
    {
      name: 'missing false branch',
      input: 'true ? 1 :',
      span: { start: 10, end: 10 },
    },
    {
      name: 'extra colon',
      input: 'true ? 1 : 2 : 3',
      span: { start: 13, end: 14 },
    },
    {
      name: 'colon outside its group',
      input: '(true ? 1) : 2',
      span: { start: 9, end: 10 },
    },
    {
      name: 'missing logical operand',
      input: 'true &&',
      span: { start: 7, end: 7 },
    },
    {
      name: 'single ampersand',
      input: 'true & false',
      span: { start: 5, end: 6 },
    },
    { name: 'single pipe', input: 'true | false', span: { start: 5, end: 6 } },
    {
      name: 'extra question mark after null coalescing',
      input: 'null ??? 1',
      span: { start: 7, end: 8 },
    },
    {
      name: 'missing call closing parenthesis',
      input: "FORMAT_NUM('😀'",
      span: { start: 15, end: 15 },
    },
    {
      name: 'missing argument and call closing parenthesis',
      input: 'FORMAT_NUM(',
      span: { start: 11, end: 11 },
    },
    {
      name: 'missing first argument',
      input: "FORMAT_NUM(, 'x')",
      span: { start: 11, end: 12 },
    },
    {
      name: 'missing middle argument',
      input: "FORMAT_NUM('😀',,'x')",
      span: { start: 16, end: 17 },
    },
    {
      name: 'trailing comma',
      input: "FORMAT_NUM('a',)",
      span: { start: 15, end: 16 },
    },
    {
      name: 'missing comma',
      input: "FORMAT_NUM('a' 'b')",
      span: { start: 15, end: 18 },
    },
    {
      name: 'comma in a group',
      input: "FORMAT_NUM(('a','b'), 'c')",
      span: { start: 15, end: 16 },
    },
    { name: 'true is reserved', input: 'true()', span: { start: 4, end: 5 } },
    { name: 'false is reserved', input: 'false()', span: { start: 5, end: 6 } },
    { name: 'null is reserved', input: 'null()', span: { start: 4, end: 5 } },
    { name: 'multiple expressions', input: '1; 2' },
    { name: 'assignment', input: 'a = 1' },
    { name: 'compound assignment', input: 'a += 1' },
    { name: 'increment', input: 'a++' },
    { name: 'decrement', input: '--a' },
    { name: 'const declaration', input: 'const a = 1' },
    { name: 'let declaration', input: 'let a = 1' },
    { name: 'var declaration', input: 'var a = 1' },
    { name: 'function declaration', input: 'function f() {}' },
    { name: 'if statement', input: 'if (true) 1' },
    { name: 'for statement', input: 'for (;;) {}' },
    { name: 'switch statement', input: 'switch (1) {}' },
    { name: 'while statement', input: 'while (true) {}' },
    { name: 'with statement', input: 'with (event) {}' },
    { name: 'dot access', input: 'event.severity', span: { start: 5, end: 6 } },
    {
      name: 'bracket access',
      input: 'event["severity"]',
      span: { start: 5, end: 6 },
    },
    { name: 'dot access after a path', input: 'event::source.ip' },
    { name: 'bracket access after a path', input: "event::source['ip']" },
    { name: 'calling a path value', input: 'event::severity()' },
    {
      name: 'bare window identifier',
      input: 'window',
      span: { start: 0, end: 6 },
    },
    {
      name: 'bare document identifier after whitespace',
      input: ' document ',
      span: { start: 1, end: 9 },
    },
    { name: 'bare Vue identifier', input: 'Vue', span: { start: 0, end: 3 } },
  ])('rejects $name', ({ input, span }) => {
    const parse = () => parseExpression(input)
    expect(parse).toThrow(ZslSyntaxError)
    expect(parse).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining(
            span === undefined ? { kind: 'syntax' } : { kind: 'syntax', span },
          ),
        ],
      }),
    )
  })

  // 지수와 16진수, 대문자 키워드, 허용 범위 밖의 공백과 줄바꿈을 거부한다.
  it.each(['1e3', '0x10', 'TRUE', '\u00a04', "'line\nfeed'"])(
    'rejects %j outside the literal grammar',
    (input) => {
      expect(() => parseExpression(input)).toThrow(ZslSyntaxError)
    },
  )

  // 자릿수 규칙을 만족해도 변환 결과가 유한하지 않으면 숫자 리터럴을 거부한다.
  // 진단 범위는 숫자 원문 전체다.
  it('rejects a decimal that cannot be represented as a finite number', () => {
    const input = '9'.repeat(309)
    const parse = () => parseExpression(input)
    expect(parse).toThrow(ZslSyntaxError)
    expect(parse).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({
            kind: 'syntax',
            span: { start: 0, end: input.length },
          }),
        ],
      }),
    )
  })
})
