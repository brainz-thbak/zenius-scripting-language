# ZSL.diagnose()

템플릿의 컴파일·검사 오류를 예외 대신 진단 배열로 돌려준다.

```ts
diagnose(source: string): readonly ZslDiagnostic[]

interface ZslDiagnostic {
  readonly code: string
  readonly message: string
  readonly span: { readonly start: number; readonly end: number }
}
```

## 매개변수

| 이름     | 타입     | 설명                                                     |
| -------- | -------- | -------------------------------------------------------- |
| `source` | `string` | 일반 텍스트와 선택적인 `${...}` 표현식 구간을 담은 원문. |

## 반환값

`readonly ZslDiagnostic[]`. 원문 순서대로 나열한 진단 배열이다. 오류가 없으면 빈 배열이다.

| 속성      | 설명                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------ |
| `code`    | 오류의 `code`. 목록은 [오류 클래스와 코드](error-codes.md)에 있다.                               |
| `message` | 오류 세부 항목([`ZslIssue`](zsl-issue.md))의 `message`. 입력 길이 초과에서는 오류의 `message`다. |
| `span`    | 템플릿 원문에서 0부터 시작하는 UTF-16 범위. 시작은 포함하고 끝은 제외한다.                       |

## 설명

`${...}` 구간마다 첫 오류 하나를 진단으로 낸다. 한 구간 안의 두 번째 오류는 보고하지 않는다. 컴파일·검사 단계의 오류만 보고하며, [`evaluate()`](evaluate.md)에서 나는 오류는 다루지 않는다. `ZSL` 생성자에서 인스턴스에 바인딩하므로 콜백으로 바로 전달할 수 있다.

- `${...}` 구간에서 난 오류라면 첫 진단은 [`compile()`](compile.md)이 던지는 오류와 `code`·`span`이 같다. 한 구간 안의 오류 순서도 `compile()`과 같다. 입력 길이 초과는 `code`만 같다. `compile()`의 길이 초과 오류에는 범위가 없다.
- 원문 길이가 인스턴스의 `maxInputLength`를 넘으면 파싱하지 않고 `INPUT_LENGTH_LIMIT_EXCEEDED` 진단 하나만 돌려준다. 범위는 넘친 부분인 `[maxInputLength, source.length)`다. 원문의 다른 오류는 보고하지 않는다.
- 한도 안의 원문에서 닫히지 않은 `${`는 `UNTERMINATED_TEMPLATE_EXPRESSION` 진단이 되고 예외를 던지지 않는다.
- 진단에는 `ZslIssue`의 `kind`가 없다. 원인은 `code`로 판별한다.
- 스키마에 없는 경로는 보고하지 않는다. [`checkPaths()`](check-paths.md)를 따로 부른다.

| 조건                        | 오류                        |
| --------------------------- | --------------------------- |
| `source`가 문자열이 아니다. | `ZslInvalidSourceTypeError` |

문법·검사 오류(`ZslSyntaxError`, `ZslValidationError`)만 진단으로 바꾼다. 그 밖의 예외는 엔진 내부 오류이므로 진단을 모으던 중이어도 호출을 멈추고 원래 예외를 그대로 던진다. 앞 구간에서 모은 진단도 돌려주지 않는다.

## 예제

구간마다 첫 오류를 원문 순서로 낸다. 같은 원문을 `compile()`하면 첫 진단과 같은 오류 하나를 던진다.

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL()

zsl.diagnose('${a} ${1 +} ${2 *}')
// [
//   { code: 'MISSING_CALL_OPENING_PAREN', message: "함수 이름 뒤에 여는 괄호 '('가 필요합니다.", span: { start: 2, end: 3 } },
//   { code: 'MISSING_OPERAND', message: '피연산자가 필요합니다.', span: { start: 10, end: 10 } },
//   { code: 'MISSING_OPERAND', message: '피연산자가 필요합니다.', span: { start: 17, end: 17 } },
// ]

zsl.diagnose('${1 + 2}') // []
```

입력 길이 한도를 넘으면 넘친 범위를 가리키는 진단 하나를 돌려준다.

```ts
const { diagnose } = new ZSL({ maxInputLength: 3 })

diagnose('😀${1')
// [
//   {
//     code: 'INPUT_LENGTH_LIMIT_EXCEEDED',
//     message: '템플릿 원문의 길이가 최대 3 UTF-16 코드 단위를 초과했습니다.',
//     span: { start: 3, end: 5 },
//   },
// ]
```

## 관련 항목

- [`ZSL`](zsl.md)
- [`ZSL.compile()`](compile.md)
- [`ZSL.checkPaths()`](check-paths.md)
- [`ZslIssue`](zsl-issue.md)
- [오류 클래스와 코드](error-codes.md)
