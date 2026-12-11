# ZslOptions

입출력 길이 한도와 `FORMAT_DATE`의 기본 시간대를 지정하는 [`ZSL` 생성자](zsl.md) 옵션이다.

```ts
interface ZslOptions {
  readonly maxInputLength?: number | undefined
  readonly maxOutputLength?: number | undefined
  readonly timeZone?: string | undefined
}
```

## 속성

| 이름              | 기본값      | 설명                                                                                                                                                                                                      |
| ----------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maxInputLength`  | 16,384      | 템플릿 원문의 최대 길이. 넘으면 `compile()`과 `tokenize()`는 오류를 던지고, `diagnose()`는 진단 하나를, `checkPaths()`는 빈 배열을, `complete()`는 빈 결과를, `signatureHelp()`는 `undefined`를 돌려준다. |
| `maxOutputLength` | 65,536      | 평가 결과 문자열, `+` 문자열 연결 결과, `JOIN` 결과의 최대 길이.                                                                                                                                          |
| `timeZone`        | `undefined` | `FORMAT_DATE`에서 셋째 인자를 생략할 때 적용하는 시간대.                                                                                                                                                  |

## 설명

두 한도는 UTF-16 코드 단위로 계산한다. 문자열의 `length`와 같은 단위다. 각 속성은 0 이상의 안전한 정수로 지정한다. 생략하거나 `undefined`를 전달하면 해당 기본값을 사용한다. `ZSL` 인스턴스는 생성할 때 계산한 한도를 사용한다.

`timeZone`은 `FORMAT_DATE`의 셋째 인자와 같은 규칙으로 검사한다. `UTC` 또는 실행 환경이 지원하는 IANA 시간대 이름을 받는다. 생략하거나 `undefined`를 전달하면 기본 시간대가 없다. 그 밖의 값이 조건을 충족하지 못하면 생성자가 `RangeError`를 던진다. `zsl.timeZone`에서 IANA 목록의 대소문자로 맞춘 이름을 읽을 수 있다. IANA 별칭은 유지한다. [`FORMAT_DATE` 호출 형식](../functions/format-date.md#호출-형식)

## 예제

입력 한도와 기본 시간대를 지정하고 출력에는 기본 한도를 사용한다.

```ts
import { ZSL, type ZslOptions } from '@rnd2/zsl'

const options: ZslOptions = { maxInputLength: 512, timeZone: 'asia/seoul' }
const zsl = new ZSL(options)

zsl.maxInputLength // 512
zsl.maxOutputLength // 65536
zsl.timeZone // 'Asia/Seoul'
```

## 관련 항목

- [`ZSL`](zsl.md)
- [입력과 길이 제한 오류](error-codes.md#입력과-길이-제한)
