import type { ExpressionAst, ListAst, PathAst } from './ast/index.js'
import {
  type BuiltinArgumentCounts,
  builtinFunctionNames,
} from './functions/functions.js'
import type { ZslFunctionParameter, ZslFunctionSignature } from './zsl/types.js'

// EXIST와 목록 연산은 등록 함수가 아니다. 첫 인자로 경로 하나를 받고 그 경로를 값으로 평가하지 않는 전용 구문이다.
export const existKeyword = 'EXIST'

type ListArguments<
  Name extends ListAst['name'],
  Node = ListAst,
> = Node extends ListAst
  ? Name extends Node['name']
    ? Node['args']
    : never
  : never

// 인자 수는 경로 하나와 ListAst의 나머지 인자 수의 합이다.
const listOperations = {
  COUNT: 1,
  JOIN: 2,
  CONTAINS: 2,
} as const satisfies {
  readonly [Name in ListAst['name']]: [
    PathAst,
    ...ListArguments<Name>,
  ]['length']
}

type ExistAst = Extract<ExpressionAst, { kind: 'exist' }>

type ArgumentCounts = BuiltinArgumentCounts & {
  readonly [existKeyword]: [ExistAst['path']]['length']
} & typeof listOperations

type CallableName = keyof ArgumentCounts

type ParameterList<
  Count extends number,
  List extends readonly ZslFunctionParameter[] = readonly [],
> = number extends Count
  ? never
  : List['length'] extends Count
    ? List
    : ParameterList<Count, readonly [...List, ZslFunctionParameter]>

const listPathParameter = {
  name: 'path',
  description: '괄호로 감싸지 않은 경로다. 경로의 값은 배열이어야 한다.',
}

// 인자 이름과 설명은 docs/functions/의 함수 문서와 같아야 한다.
const signatureRows = {
  FORMAT_NUM: {
    description: '숫자를 지정한 서식의 문자열로 표시한다.',
    parameters: [
      { name: 'number', description: '유한한 number 또는 bigint.' },
      { name: 'pattern', description: '숫자 서식을 담은 문자열.' },
    ],
  },
  FORMAT_DATE: {
    description:
      'ISO 날짜·시간 문자열 또는 UTC 에포크 밀리초를 지정한 시간대와 서식으로 표시한다.',
    parameters: [
      {
        name: 'value',
        description:
          '2026-11-27T05:30:45.120Z처럼 시간대가 명시된 ISO 날짜·시간 문자열 또는 UTC 에포크 밀리초 숫자.',
      },
      {
        name: 'pattern',
        description:
          '날짜 토큰과 문구를 담은 출력 서식. 예시는 MM월dd일 HH시mm분이다.',
      },
      {
        name: 'timeZone',
        description:
          'UTC 또는 Asia/Seoul 같은 IANA 시간대 이름. 생략하면 인스턴스의 timeZone 옵션을 쓰고, 옵션이 없으면 UTC다.',
      },
    ],
  },
  NUM: {
    description:
      '숫자를 나타내는 문자열을 크기를 비교할 수 있는 숫자로 바꾼다.',
    parameters: [
      {
        name: 'value',
        description: '숫자를 나타내는 문자열, 유한한 number 또는 bigint.',
      },
    ],
  },
  DATE: {
    description: 'ISO 날짜·시간 문자열을 크기를 비교할 수 있는 숫자로 바꾼다.',
    parameters: [
      {
        name: 'value',
        description:
          '2026-11-27T05:30:45.120Z처럼 시간대가 명시된 ISO 날짜·시간 문자열.',
      },
    ],
  },
  EXIST: {
    description: '경로의 마지막 구간에 값이 저장되어 있는지 확인한다.',
    parameters: [
      {
        name: 'path',
        description:
          '괄호로 감싸지 않은 경로다. 계산 구간 event::(keys::name)은 쓸 수 있다.',
      },
    ],
  },
  COUNT: {
    description: '경로가 가리키는 배열의 항목 수를 센다.',
    parameters: [listPathParameter],
  },
  JOIN: {
    description:
      '경로가 가리키는 배열의 항목을 구분자로 이어 붙인 문자열을 만든다.',
    parameters: [
      listPathParameter,
      { name: 'separator', description: '문자열로 평가되는 표현식이다.' },
    ],
  },
  CONTAINS: {
    description: '경로가 가리키는 배열에 값과 같은 항목이 있는지 확인한다.',
    parameters: [
      listPathParameter,
      {
        name: 'value',
        description: '찾을 값이다. 값의 종류는 제한하지 않는다.',
      },
    ],
  },
} satisfies {
  readonly [Name in CallableName]: {
    readonly description: string
    readonly parameters: ParameterList<ArgumentCounts[Name]>
  }
}

const callableNameList: readonly CallableName[] = [
  ...builtinFunctionNames,
  existKeyword,
  ...(Object.keys(listOperations) as (keyof typeof listOperations)[]),
]

export const callableNames: readonly string[] = callableNameList

export const zslFunctionSignatures: readonly ZslFunctionSignature[] =
  Object.freeze(
    callableNameList.map(
      (name): ZslFunctionSignature =>
        Object.freeze({
          name,
          description: signatureRows[name].description,
          parameters: Object.freeze(
            signatureRows[name].parameters.map(
              ({ name, description }): ZslFunctionParameter =>
                Object.freeze({ name, description }),
            ),
          ),
        }),
    ),
  )

const signaturesByName = new Map(
  zslFunctionSignatures.map((signature) => [signature.name, signature]),
)

export function findFunctionSignature(
  name: string,
): ZslFunctionSignature | undefined {
  return signaturesByName.get(name)
}

export function isListOperationName(name: string): name is ListAst['name'] {
  return Object.hasOwn(listOperations, name)
}

export function listOperationArgumentCount(name: ListAst['name']): number {
  return listOperations[name]
}

export function isPathOnlyCallableName(name: string): boolean {
  return name === existKeyword || isListOperationName(name)
}

export function isCallableName(name: string): boolean {
  return signaturesByName.has(name)
}
