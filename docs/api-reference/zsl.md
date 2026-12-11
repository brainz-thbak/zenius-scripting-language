# ZSL

템플릿을 컴파일·진단·완성하고 경로를 검사하거나 토큰으로 나누고 호출 시그니처를 찾는 인스턴스를 생성한다. 인스턴스에 입출력 길이 한도와 `FORMAT_DATE`의 기본 시간대를 지정할 수 있다.

```ts
constructor(options?: ZslOptions)
```

## 매개변수

| 이름      | 타입                           | 설명                                                  |
| --------- | ------------------------------ | ----------------------------------------------------- |
| `options` | [`ZslOptions`](zsl-options.md) | 선택 사항. 입출력 길이 한도와 기본 시간대를 지정한다. |

## 반환값

`ZSL` 인스턴스. [`compile()`](compile.md)로 템플릿을 컴파일하고 [`tokenize()`](tokenize.md)로 토큰을 나누며 [`diagnose()`](diagnose.md)로 오류를 진단 배열로 받는다. [`checkPaths()`](check-paths.md)로 스키마에 없는 경로를 진단 배열로 받는다. [`complete()`](complete.md)로 피연산자 자리의 함수 이름과 최상위 키, `::` 뒤의 하위 키 후보를 받는다. [`signatureHelp()`](signature-help.md)로 커서를 감싼 함수 호출의 시그니처와 현재 인자를 받는다.

## 메서드

| 메서드                                               | 설명                                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [`compile(source)`](compile.md)                      | 템플릿 원문을 파싱하고 검사해 `Expression`을 반환한다.                                                 |
| [`tokenize(source)`](tokenize.md)                    | 쓰다 만 템플릿과 오류가 있는 템플릿도 원문 끝까지 토큰 배열로 나눈다.                                  |
| [`diagnose(source)`](diagnose.md)                    | 컴파일·검사 오류를 예외 대신 진단 배열로 돌려준다.                                                     |
| [`checkPaths(source, schema)`](check-paths.md)       | 스키마에 없는 키를 가리키는 경로를 진단 배열로 돌려준다.                                               |
| [`complete(source, offset, options)`](complete.md)   | 피연산자 자리의 함수 이름과 최상위 키, `::` 뒤의 하위 키를 후보로 제안한다. 바꿀 원문 범위도 돌려준다. |
| [`signatureHelp(source, offset)`](signature-help.md) | 커서를 감싼 함수 호출의 시그니처와 커서가 있는 인자의 위치를 돌려준다.                                 |

## 설명

길이 한도는 UTF-16 코드 단위로 계산한다. 기본값은 입력 16,384, 출력 65,536이다. 각 옵션을 생략하거나 `undefined`로 지정하면 해당 기본값을 사용한다. 인스턴스에서 `maxInputLength`와 `maxOutputLength`를 읽을 수 있다.

`readonly timeZone?: string | undefined`는 인스턴스의 기본 시간대다. 이 속성은 대소문자를 IANA 목록에 맞춘 이름을 반환하고 별칭은 그대로 보존한다. 기본 시간대를 지정하지 않으면 `undefined`다.

옵션에 `null`, 배열, 또는 `undefined` 이외의 원시값을 전달하면 `TypeError`를 던진다. 길이 한도가 0 이상의 안전한 정수가 아니면 `RangeError`를 던진다. `timeZone`이 `undefined`가 아니면 `UTC` 또는 실행 환경이 지원하는 IANA 시간대 이름이어야 하며, 그렇지 않으면 `RangeError`를 던진다.

## 예제

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL({
  maxInputLength: 256,
  maxOutputLength: 128,
  timeZone: 'asia/seoul',
})

zsl.maxInputLength // 256
zsl.timeZone // 'Asia/Seoul'
zsl.compile('합계: ${4 + 6}').evaluate() // '합계: 10'
zsl.tokenize('합계: ${4 + 6}')
```

## 관련 항목

- [`ZslOptions`](zsl-options.md)
- [`ZSL.compile()`](compile.md)
- [`ZSL.tokenize()`](tokenize.md)
- [`ZSL.diagnose()`](diagnose.md)
- [`ZSL.checkPaths()`](check-paths.md)
- [`ZSL.complete()`](complete.md)
- [`ZSL.signatureHelp()`](signature-help.md)
- [`Expression.evaluate()`](evaluate.md)
