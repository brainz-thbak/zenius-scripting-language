# 0030 진단과 컴파일 오류의 일치 범위와 진단의 입력

이 ADR은 [ADR 0029](0029-shared-segment-results-for-compile-and-diagnostics.md) 배경의 "진단의 첫 항목은 `compile()` 이 던지는 오류와 `code` · `span` 이 같아야 한다"가 적용되는 범위를 정한다. [ADR 0026](0026-public-token-contract.md) 배경에서 진단(alpha.2)을 토큰 목록의 소비자로 든 부분을 대체한다. 0026·0029 의 나머지 결정은 유지한다.

## 배경

입력 길이 한도를 넘으면 `compile()` 은 `issues` 가 빈 `ZslInputLengthLimitExceededError` 를 던진다. 이 오류에는 범위가 없다. [ADR 0028](0028-diagnostics-api-contract.md) 은 같은 경우의 진단 범위를 `[maxInputLength, source.length)` 로 정한다. [입력 길이 오류](../../src/exception/length-limit-exceeded-error.ts)

ADR 0029 에서 진단은 컴파일과 공유하는 구간 결과 생성기를 읽는다. 공개 토큰 목록은 읽지 않는다.

## 결정

- "진단의 첫 항목은 `compile()` 오류와 `code` · `span` 이 같다"는 `${ }` 구간에서 난 오류에 적용한다. 입력 길이 초과는 `code` 만 같고, 범위는 ADR 0028 을 따른다.
- alpha.2 의 진단은 공개 토큰 목록이 아니라 컴파일과 공유하는 구간 결과를 읽는다. ADR 0026 의 공개 토큰 계약은 하이라이트(alpha.3), 완성(alpha.6, alpha.7), 시그니처 도움말(alpha.8)에 적용한다.

## 근거와 결과

입력 길이 초과는 구간을 나누기 전에 난다. `compile()` 은 범위 없는 오류를 던지지만, 에디터는 밑줄을 그릴 범위가 필요하므로 진단은 한도를 넘은 부분을 범위로 준다.

진단이 토큰 목록을 읽으면 컴파일과 다른 경로로 오류를 찾게 되어 첫 진단이 `compile()` 오류와 달라질 수 있다. 구간 결과를 읽으면 같은 오류 객체에서 나온다.

## 확인 사례

| 입력 또는 동작 (JavaScript 문자열 표기)                                      | 기대 결과                                                       |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `const { diagnose } = new ZSL({ maxInputLength: 3 })` 후 `diagnose('😀${1')` | `INPUT_LENGTH_LIMIT_EXCEEDED` `[3, 5)` 하나                     |
| `new ZSL({ maxInputLength: 3 }).compile('😀${1')`                            | `INPUT_LENGTH_LIMIT_EXCEEDED` 를 던진다. `issues` 는 비어 있다. |

## 관련 로드맵

- [alpha.2 진단 목록](../roadmap/0.2.0-alpha/alpha.2.md)
