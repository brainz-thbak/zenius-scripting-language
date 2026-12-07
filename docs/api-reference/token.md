# ZslToken

[`ZSL.tokenize()`](tokenize.md)가 반환하는 토큰과 토큰 종류(`ZslTokenKind`)의 타입이다. 패키지에서 `import type`으로 가져온다.

```ts
import type {
  ZslToken,
  ZslTokenError,
  ZslTokenErrorCode,
  ZslTokenKind,
} from '@rnd2/zsl'
```

```ts
type ZslTokenKind =
  | 'text'
  | 'templateOpen'
  | 'templateClose'
  | 'identifier'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'operator'
  | 'question'
  | 'colon'
  | 'pathSeparator'
  | 'leftParen'
  | 'rightParen'
  | 'comma'
  | 'error'

type ZslTokenErrorCode =
  | 'INVALID_STRING_CHARACTER'
  | 'MISSING_FRACTION_DIGIT'
  | 'NON_FINITE_NUMBER_LITERAL'
  | 'UNEXPECTED_CHARACTER'
  | 'UNSUPPORTED_ESCAPE'
  | 'UNTERMINATED_STRING'

type SourceSpan = { readonly start: number; readonly end: number }

interface ZslTokenError {
  readonly code: ZslTokenErrorCode
  readonly span: SourceSpan
}

type TokenFieldsByKind = {
  text: { readonly error?: never }
  templateOpen: { readonly terminated: boolean; readonly error?: never }
  templateClose: { readonly error?: never }
  string:
    | { readonly terminated: true; readonly error?: ZslTokenError }
    | { readonly terminated: false; readonly error: ZslTokenError }
  error: { readonly error: ZslTokenError }
}

type ZslToken = {
  [Kind in ZslTokenKind]: {
    readonly kind: Kind
    readonly span: SourceSpan
  } & (Kind extends keyof TokenFieldsByKind
    ? TokenFieldsByKind[Kind]
    : { readonly error?: ZslTokenError })
}[ZslTokenKind]
```

## 속성

| 이름         | 타입                                               | 설명                                                                                                                         |
| ------------ | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `kind`       | `ZslTokenKind`                                     | 토큰의 종류. 아래 16개 값 중 하나다.                                                                                         |
| `span`       | `{ readonly start: number; readonly end: number }` | 템플릿 원문에서 0부터 시작하는 UTF-16 코드 단위 범위. `start`를 포함하고 `end`를 제외한다.                                   |
| `terminated` | `boolean`                                          | `string`과 `templateOpen` 토큰에만 있다. 문자열의 닫는 따옴표 또는 표현식 구간의 닫는 `}`가 있으면 `true`, 없으면 `false`다. |
| `error`      | `ZslTokenError`                                    | 토큰에서 발견한 오류. `error` 토큰과 닫히지 않은 `string` 토큰에는 항상 있다.                                                |

## ZslTokenKind

토큰 종류는 16개다.

| 종류            | 의미                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `text`          | 표현식 구간 밖의 일반 텍스트. `\${` 이스케이프와 `${` 앞의 짝지은 역슬래시를 원문 그대로 포함한다. |
| `templateOpen`  | 표현식 구간을 여는 `${`. `terminated`로 닫는 `}`가 있는지 나타낸다.                                |
| `templateClose` | 표현식 구간을 닫는 `}`. 닫히지 않은 구간에는 나오지 않는다.                                        |
| `identifier`    | 식별자(`event`, `FORMAT_NUM`, `EXIST` 등). 경로 키와 함수 이름을 구분하지 않는다.                  |
| `string`        | 작은따옴표 또는 큰따옴표 문자열 리터럴. `terminated`로 닫는 따옴표가 있는지 나타낸다.              |
| `number`        | 숫자 리터럴(`42`, `3.14` 등).                                                                      |
| `boolean`       | 불리언 리터럴(`true`, `false`). 경로 구간 자리에 쓰여도 `boolean`이다.                             |
| `null`          | 널 리터럴(`null`). 경로 구간 자리에 쓰여도 `null`이다.                                             |
| `operator`      | 단항·이항 연산자(`+`, `-`, `*`, `/`, `%`, `<`, `<=`, `>`, `>=`, `==`, `!=`, `&&`, `\|\|`, `??`).   |
| `question`      | 조건 연산자의 `?`.                                                                                 |
| `colon`         | 조건 연산자의 `:`.                                                                                 |
| `pathSeparator` | 경로 구분자 `::`.                                                                                  |
| `leftParen`     | 여는 괄호 `(`.                                                                                     |
| `rightParen`    | 닫는 괄호 `)`.                                                                                     |
| `comma`         | 인자 구분 쉼표 `,`.                                                                                |
| `error`         | 위 종류로 인식할 수 없는 문자나 문자소. 항상 `error` 속성을 가진다.                                |

## 설명

토큰에는 리터럴 값이나 식별자 이름 같은 파생 필드가 없다. 원문 텍스트는 `source.slice(token.span.start, token.span.end)`로 읽는다. `bigint` 같은 직렬화할 수 없는 값을 담지 않으므로 토큰 배열을 그대로 JSON으로 직렬화할 수 있다.

공백 토큰과 끝(`eof`) 토큰은 내지 않는다. 두 토큰이 붙어 있는지는 앞 토큰의 `span.end`와 다음 토큰의 `span.start`가 같은지로 확인한다.

오류가 난 토큰도 원래 종류를 유지한다. `string` 토큰의 `terminated`는 `error`와 따로 담으므로 `'a\q'`(닫힌 문자열)와 `'a\qb`(닫히지 않은 문자열)를 구별할 수 있다. `error.span`은 토큰의 `span`과 다를 수 있다. 이어지는 `error` 토큰은 하나로 합치지 않는다. `text` 토큰과 `error` 토큰은 여러 줄에 걸칠 수 있다.

표현식에서 허용되지 않는 비ASCII 문자를 `identifier`와 `error` 중 어느 쪽으로 분류할지와 글자 묶음의 경계는 JavaScript 엔진이 사용하는 Unicode 버전을 따른다. 오류 코드를 선택하고 범위를 정하는 규칙은 실행 환경에서 동일하다.

## 예제

토큰의 `span`으로 원문을 읽고, `terminated`와 `error`로 상태를 확인한다.

```ts
import { ZSL, type ZslToken } from '@rnd2/zsl'

const source = "알림: ${'a\\qb}"
const tokens: readonly ZslToken[] = new ZSL().tokenize(source)

for (const token of tokens) {
  const raw = source.slice(token.span.start, token.span.end)
  if (token.kind === 'string' && !token.terminated) {
    console.log('닫히지 않은 문자열:', raw, token.error)
  }
}
```

## 관련 항목

- [`ZSL.tokenize()`](tokenize.md)
- [`ZslIssue`](zsl-issue.md)
- [오류 클래스와 코드](error-codes.md)
- [공개 토큰 계약 ADR](../adr/0026-public-token-contract.md)
