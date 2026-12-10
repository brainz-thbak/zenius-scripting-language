# ZSL.checkPaths()

템플릿의 경로를 스키마와 대조해 스키마에 없는 키를 진단 배열로 돌려준다.

```ts
checkPaths(
  source: string,
  schema: ZslSchema | undefined,
): readonly ZslDiagnostic[]

interface ZslDiagnostic {
  readonly code: string
  readonly message: string
  readonly span: { readonly start: number; readonly end: number }
}
```

## 매개변수

| 이름     | 타입                     | 설명                                                                                              |
| -------- | ------------------------ | ------------------------------------------------------------------------------------------------- |
| `source` | `string`                 | 일반 텍스트와 선택적인 `${...}` 표현식 구간을 담은 원문.                                          |
| `schema` | `ZslSchema \| undefined` | 컨텍스트 키 트리([`ZslSchema`](schema.md)). 생략할 수 없고, 스키마가 없으면 `undefined`를 넘긴다. |

## 반환값

`readonly ZslDiagnostic[]`. 원문 순서대로 나열한 진단 배열이다. 없는 키가 없으면 빈 배열이다.

| 속성      | 설명                                                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `code`    | [`UNKNOWN_PATH_KEY`](error-codes.md#unknown_path_key).                                               |
| `message` | `스키마에 없는 키 'sevrity'입니다.` 형식의 문장. 키 자리에는 따옴표와 이스케이프를 푼 키가 들어간다. |
| `span`    | 처음 없는 키 구간의 원문 범위. UTF-16 반개구간이다. 문자열 구간이면 따옴표를 포함한다.               |

## 설명

`ZSL` 생성자에서 인스턴스에 바인딩하므로 콜백으로 바로 전달할 수 있다. [`diagnose()`](diagnose.md)는 경로를 검사하지 않는다. 컴파일 오류와 경로 진단이 모두 필요하면 두 메서드를 부른다.

`checkPaths()`를 부르는 쪽은 넘기는 스키마의 목록이 그 위치의 키 전부라고 선언하는 것이다. 값이 없을 수 있는 키도 목록에 적는다. 키 일부만 담은 스키마는 있는 키도 보고한다.

- 최상위 목록을 포함해 목록에 없는 키는 없는 키다. `fields: []` 아래의 키는 모두 없는 키다.
- `fields`를 생략한 키 아래는 모름이며 보고하지 않는다.
- 키는 [컨텍스트 조회](../path.md)와 같이 찾는다. 정확히 같은 이름을 먼저 찾고, 없으면 NFC로 맞는 이름이 하나일 때 그것을 쓴다. 대소문자를 구분한다. 같은 부모 아래 같은 `name`이 여럿이면 처음 것을 쓴다.
- 모든 정적 경로를 검사한다. `EXIST`의 인자, `??`의 왼쪽, `EXIST`로 지킨 분기에도 같은 규칙을 적용한다.
- 계산 구간 `(...)` 뒤의 키는 검사하지 않는다. 계산식 안의 경로는 검사한다.
- 경로 하나에 진단은 최대 하나다. 처음 없는 키에서 멈춘다.
- 파싱·검사 오류가 있는 `${...}` 구간은 건너뛰고 다른 구간은 검사한다.

원문 길이가 인스턴스의 `maxInputLength`를 넘으면 원문을 읽지 않고 빈 배열을 돌려준다. `schema`가 `undefined`여도 빈 배열이다.

최상위 목록과 하위 목록은 정적 경로를 따라 실제로 읽을 때만 검사한다. 검사할 정적 경로가 없으면 스키마를 읽지 않는다.

| 조건                                   | 오류                        |
| -------------------------------------- | --------------------------- |
| `source`가 문자열이 아니다.            | `ZslInvalidSourceTypeError` |
| 읽은 스키마 노드의 모양이 맞지 않는다. | `TypeError`                 |

## 예제

```ts
import { ZSL, type ZslSchema } from '@rnd2/zsl'

const { checkPaths } = new ZSL()
const schema: ZslSchema = [
  { name: 'event', fields: [{ name: 'severity' }, { name: 'tags' }] },
]

checkPaths('${event::sevrity}', schema)
// [
//   {
//     code: 'UNKNOWN_PATH_KEY',
//     message: "스키마에 없는 키 'sevrity'입니다.",
//     span: { start: 9, end: 16 },
//   },
// ]

checkPaths('${evnt::severity}', schema).map(({ span }) => span) // [{ start: 2, end: 6 }]
checkPaths('${event::(event::feild)::x}', schema).map(({ span }) => span) // [{ start: 17, end: 22 }]
checkPaths('${event::severity::x}', schema) // []
checkPaths('${event::sevrity}', undefined) // []
```

## 관련 항목

- [`ZSL`](zsl.md)
- [`ZslSchema`](schema.md)
- [`ZSL.diagnose()`](diagnose.md)
- [Monaco Editor 연동](monaco.md#경로-경고)
