# ZSL.signatureHelp()

커서를 감싼 함수 호출의 시그니처와 커서가 있는 인자의 위치를 돌려준다.

```ts
signatureHelp(source: string, offset: number): ZslSignatureHelp | undefined

interface ZslSignatureHelp {
  readonly signature: ZslFunctionSignature
  readonly activeParameter: number
}

interface ZslFunctionSignature {
  readonly name: string
  readonly description: string
  readonly parameters: readonly ZslFunctionParameter[]
}

interface ZslFunctionParameter {
  readonly name: string
  readonly description: string
}

const zslFunctionSignatures: readonly ZslFunctionSignature[]
```

## 매개변수

| 이름     | 타입     | 설명                                                     |
| -------- | -------- | -------------------------------------------------------- |
| `source` | `string` | 일반 텍스트와 선택적인 `${...}` 표현식 구간을 담은 원문. |
| `offset` | `number` | 커서 위치. 원문에서 0부터 시작하는 UTF-16 오프셋이다.    |

## 반환값

`ZslSignatureHelp` 또는 `undefined`. 커서를 감싼 호출이 없으면 `undefined`다.

| 속성                    | 설명                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `signature`             | 감싼 호출의 시그니처. `zslFunctionSignatures`에 있는 같은 객체다.                    |
| `activeParameter`       | 그 호출의 괄호 깊이에서 커서 앞에 있는 `,`의 수. 인자 수 이상이어도 그대로 돌려준다. |
| `signature.name`        | 함수 또는 전용 구문 이름.                                                            |
| `signature.description` | 함수 설명. 마크다운 없는 한국어 평문이다.                                            |
| `signature.parameters`  | 생략할 수 있는 인자까지 포함한 목록. 길이는 그 함수가 받을 수 있는 최대 인자 수다.   |
| `parameter.name`        | 인자 이름. [함수 문서](../functions.md)의 호출 형식에 쓴 이름이다.                   |
| `parameter.description` | 인자 설명. 마크다운 없는 한국어 평문이다.                                            |

## 설명

`ZSL` 생성자에서 인스턴스에 바인딩하므로 콜백으로 바로 전달할 수 있다. 원문 길이가 인스턴스의 `maxInputLength`를 넘으면 원문을 읽지 않고 `undefined`를 돌려준다. 편집 중 문법 오류가 있어도 감싼 호출을 찾는다.

| 조건                                                      | 오류                        |
| --------------------------------------------------------- | --------------------------- |
| `source`가 문자열이 아니다.                               | `ZslInvalidSourceTypeError` |
| `offset`이 `0` 이상 `source.length` 이하의 정수가 아니다. | `RangeError`                |

### 감싼 호출

원문 전체를 [`tokenize()`](tokenize.md)와 같은 토큰으로 나눈 뒤, 끝이 `offset` 이하인 토큰을 커서 앞에서부터 거꾸로 훑는다. 커서에 걸친 토큰은 보지 않으므로 문자열 안의 `(`·`)`·`,`는 세지 않는다.

1. 닫힌 괄호 쌍과 그 안쪽은 건너뛴다. 안쪽 괄호 안의 `,`는 세지 않는다.
2. 짝 없는 `(` 바로 앞이 이름이면 호출 괄호다. 이름과 `(` 사이에 공백을 둘 수 있다. 맞닿은 식별자, `true`·`false`·`null` 토큰을 한 이름으로 읽는다.
   - 이름이 호출 가능한 이름(대소문자 구분)이고, 이름 앞이 `::`가 아니고, 이름에 오류 토큰이 없으면 그 호출이 답이다.
   - 그 밖의 이름이면 찾기를 멈추고 `undefined`다. `${num(|`, `${event::NUM(|`, `${NUM(FOO(|`, `${FORMAT_NUM(한NUM(|`가 이 경우다.
3. 짝 없는 `(` 앞이 이름이 아니면 묶음 괄호나 경로 계산 구간이다. 그 괄호 안은 바깥 호출의 같은 인자이므로 센 쉼표를 버리고 바깥으로 계속 찾는다. `${FORMAT_NUM((1 + |`는 `FORMAT_NUM`의 첫째 인자다.
4. `${`에 닿거나 `}`를 먼저 만나면 커서가 호출 밖이므로 `undefined`다.

호출의 `)` 토큰이 커서 앞에서 끝나면 그 호출은 커서를 감싸지 않는다. `${FORMAT_NUM(|)}`는 감싸고 `${NUM(1)|`는 감싸지 않는다. 이름 위나 `(` 앞(`${NU|M(1)}`, `${NUM|(1)}`)도 감싸지 않는다.

| 입력(`\|`는 커서)               | `signature.name` | `activeParameter` |
| ------------------------------- | ---------------- | ----------------- |
| `${FORMAT_NUM(event::count, \|` | `FORMAT_NUM`     | `1`               |
| `${FORMAT_NUM(NUM(\|`           | `NUM`            | `0`               |
| `${FORMAT_NUM("a,b", \|`        | `FORMAT_NUM`     | `1`               |
| `${EXIST(event::(keys::\|`      | `EXIST`          | `0`               |
| `${NUM(1, \|`                   | `NUM`            | `1`               |
| `${NUM(1)} x ${FORMAT_NUM(\|`   | `FORMAT_NUM`     | `0`               |

## `zslFunctionSignatures`

호출 가능한 이름마다 시그니처 하나를 담은 배열이다. ESM과 CommonJS 진입점이 모두 내보낸다. 순서는 `FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE`, `EXIST`, `COUNT`, `JOIN`, `CONTAINS`다. 배열과 그 안의 시그니처·인자 목록·인자 객체는 모두 얼어 있다. 커서 위치 없이 함수 목록과 설명을 보여 줄 때 쓴다.

| 이름          | 인자                           |
| ------------- | ------------------------------ |
| `FORMAT_NUM`  | `number`, `pattern`            |
| `FORMAT_DATE` | `value`, `pattern`, `timeZone` |
| `NUM`         | `value`                        |
| `DATE`        | `value`                        |
| `EXIST`       | `path`                         |
| `COUNT`       | `path`                         |
| `JOIN`        | `path`, `separator`            |
| `CONTAINS`    | `path`, `value`                |

`FORMAT_DATE`의 시그니처에는 모든 인스턴스에서 `timeZone`이 포함된다. 인자 설명을 보면 [`timeZone` 옵션](zsl-options.md)을 지정한 인스턴스에서만 생략할 수 있음을 알 수 있다.

## 예제

```ts
import { ZSL, zslFunctionSignatures } from '@rnd2/zsl'

const { signatureHelp } = new ZSL()

signatureHelp('${FORMAT_NUM(event::count, ', 27)
// {
//   signature: {
//     name: 'FORMAT_NUM',
//     description: '숫자를 지정한 서식의 문자열로 표시한다.',
//     parameters: [
//       { name: 'number', description: '유한한 number 또는 bigint.' },
//       { name: 'pattern', description: '숫자 서식을 담은 문자열.' },
//     ],
//   },
//   activeParameter: 1,
// }

signatureHelp('${NUM(1)', 8) // undefined

zslFunctionSignatures.map(({ name }) => name)
// ['FORMAT_NUM', 'FORMAT_DATE', 'NUM', 'DATE', 'EXIST', 'COUNT', 'JOIN', 'CONTAINS']
```

## 관련 항목

- [`ZSL`](zsl.md)
- [`ZSL.complete()`](complete.md)
- [Monaco Editor 연동](monaco.md#시그니처-제공자)
- [템플릿 내장 함수](../functions.md)
