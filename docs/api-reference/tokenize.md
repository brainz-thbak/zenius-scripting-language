# ZSL.tokenize()

쓰다 만 템플릿과 오류가 있는 템플릿도 원문 끝까지 토큰 배열로 나눈다.

```ts
tokenize(source: string): readonly ZslToken[]
```

## 매개변수

| 이름     | 타입     | 설명                                                     |
| -------- | -------- | -------------------------------------------------------- |
| `source` | `string` | 일반 텍스트와 선택적인 `${...}` 표현식 구간을 담은 원문. |

## 반환값

`readonly ZslToken[]`. 템플릿 원문 순서대로 나눈 [`ZslToken`](token.md) 배열이다. 공백 토큰과 끝(`eof`) 토큰은 포함하지 않는다.

## 설명

`source`의 타입과 길이를 [`compile()`](compile.md)과 같은 조건으로 검사한다. 이 두 조건을 통과하면 문법 오류가 있어도 예외를 던지지 않고 원문 끝까지 토큰을 반환한다. `ZSL` 생성자에서 인스턴스에 바인딩하므로 콜백으로 바로 전달할 수 있다.

| 조건                                              | 오류                               |
| ------------------------------------------------- | ---------------------------------- |
| `source`가 문자열이 아니다.                       | `ZslInvalidSourceTypeError`        |
| 원문 길이가 인스턴스의 `maxInputLength`를 넘는다. | `ZslInputLengthLimitExceededError` |

템플릿 구간과 토큰 나누기는 다음 규칙을 따른다.

- 일반 텍스트와 `${...}` 표현식 구간의 경계는 `compile()`과 같은 규칙으로 판단한다. `\${` 이스케이프는 일반 텍스트 토큰에 포함하고, `\\${a}`는 `\\`를 `text` 토큰으로, `${a}`를 표현식 구간으로 나눈다. 문자열 리터럴 안의 `}`는 표현식 구간을 닫지 않는다.
- 닫는 `}` 없이 끝난 표현식 구간은 `templateOpen`의 `terminated`가 `false`다. 원문 끝까지 표현식 토큰을 낸 뒤 `templateClose`는 내지 않는다.
- 오류가 있는 토큰도 원래 종류를 유지하고 `error`에 처음 만난 오류의 `code`와 `span`을 담는다. 종류를 알 수 없는 문자나 문자소만 `error` 토큰이 되며, 이어지는 `error` 토큰을 합치지 않는다.
- `text` 토큰과 `error` 토큰은 여러 줄에 걸칠 수 있다.
- 식별자가 경로 키인지 함수 이름인지는 구분하지 않는다. 경로 구간 자리에 쓴 `true`, `false`, `null`도 각각 `boolean`, `null` 리터럴 토큰으로 낸다.
- 토큰에는 리터럴 값이나 이름 같은 파생 필드가 없다. 원문 문자열은 `source.slice(token.span.start, token.span.end)`로 읽는다.
- 토큰의 `span`과 `error.span`은 다를 수 있다. 문자열 안의 잘못된 이스케이프(`UNSUPPORTED_ESCAPE`)는 해당 이스케이프만 `error.span`으로 가리킨다. `14.` 뒤에 결합 문자가 붙는 경우처럼 글자 경계 오류가 읽은 범위를 넘으면 토큰의 `span`은 두 범위를 합친 전체를 가리킨다. 닫는 따옴표에 결합 문자가 붙으면 문자열 토큰도 그 문자까지 포함하며, 먼저 발견한 문자열 내부 오류가 있으면 그대로 담는다.
- 오류 범위가 다음 문자열의 여는 따옴표까지 닿으면 현재 토큰은 그 따옴표 앞에서 끝난다. 여는 따옴표부터 문자열 토큰을 읽으며, 이때 `error.span`은 현재 토큰의 `span`보다 넓을 수 있다.

표현식에서 허용되지 않는 비ASCII 문자를 `identifier`와 `error` 중 어느 쪽으로 분류할지와 글자 묶음의 경계는 JavaScript 엔진이 사용하는 Unicode 버전을 따른다. 오류 코드를 선택하고 범위를 정하는 규칙은 실행 환경에서 동일하다.

## 예제

쓰다 만 템플릿을 나누면 닫히지 않은 `${`에 `terminated: false`가 표시되고 `templateClose`는 나오지 않는다.

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL()

zsl.tokenize('${event::')
// [
//   { kind: 'templateOpen', span: { start: 0, end: 2 }, terminated: false },
//   { kind: 'identifier', span: { start: 2, end: 7 } },
//   { kind: 'pathSeparator', span: { start: 7, end: 9 } },
// ]
```

인식할 수 없는 문자가 있어도 예외를 던지지 않고 `error` 토큰을 낸 뒤 이어서 읽는다.

```ts
zsl.tokenize('${1 @ 2}')
// [
//   { kind: 'templateOpen', span: { start: 0, end: 2 }, terminated: true },
//   { kind: 'number', span: { start: 2, end: 3 } },
//   {
//     kind: 'error',
//     span: { start: 4, end: 5 },
//     error: { code: 'UNEXPECTED_CHARACTER', span: { start: 4, end: 5 } },
//   },
//   { kind: 'number', span: { start: 6, end: 7 } },
//   { kind: 'templateClose', span: { start: 7, end: 8 } },
// ]
```

오류가 있는 문자열과 숫자는 원래 종류를 유지하며, 토큰 범위와 오류 범위가 다를 수 있다.

```ts
zsl.tokenize("${'a\\qb' + 1}")
// [
//   { kind: 'templateOpen', span: { start: 0, end: 2 }, terminated: true },
//   {
//     kind: 'string',
//     span: { start: 2, end: 8 },
//     terminated: true,
//     error: { code: 'UNSUPPORTED_ESCAPE', span: { start: 4, end: 6 } },
//   },
//   { kind: 'operator', span: { start: 9, end: 10 } },
//   { kind: 'number', span: { start: 11, end: 12 } },
//   { kind: 'templateClose', span: { start: 12, end: 13 } },
// ]

zsl.tokenize('${14.\u0301}')
// [
//   { kind: 'templateOpen', span: { start: 0, end: 2 }, terminated: true },
//   {
//     kind: 'number',
//     span: { start: 2, end: 6 },
//     error: { code: 'UNEXPECTED_CHARACTER', span: { start: 4, end: 6 } },
//   },
//   { kind: 'templateClose', span: { start: 6, end: 7 } },
// ]
```

## 관련 항목

- [`ZSL`](zsl.md)
- [`ZslToken`](token.md)
- [`ZSL.compile()`](compile.md)
- [오류 클래스와 코드](error-codes.md)
- [템플릿 문법](../language.md#템플릿)
