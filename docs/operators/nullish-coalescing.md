# 널 병합 `??`

왼쪽 값이 `null`이면 오른쪽 값을 반환한다.

## 형식

```text
left ?? right
```

`??`는 이항 연산자 중 가장 나중에 묶이고 왼쪽부터 묶는다. `&&`, `||`와 한 표현식에 쓸 수 있다. `false ?? false || true`는 `false ?? (false || true)`이므로 `false`다.

왼쪽 값이 `null`이면 오른쪽 값을 평가해 반환한다. 그 외에는 오른쪽을 평가하지 않고 왼쪽 값을 반환한다. `false`, `0`, 빈 문자열은 `null`이 아니므로 그대로 반환한다. 피연산자의 값의 종류는 검사하지 않는다.

경로를 조회할 수 없으면 값이 `null`이므로 빠질 수 있는 필드에 기본값을 줄 때 쓴다.

| 표현식                                          | 결과       |
| ----------------------------------------------- | ---------- |
| `null ?? 1`                                     | `1`        |
| `0 ?? 1`                                        | `0`        |
| `false ?? 1`                                    | `false`    |
| `event::assignee ?? '미지정'` (`assignee` 없음) | `'미지정'` |

## 오류

`??`는 피연산자의 값으로 오류를 내지 않는다. 피연산자를 평가하는 중 발생한 오류는 그대로 보고한다.

## 예제

```js
import { ZSL } from '@zenius/zsl'

const zsl = new ZSL()
const assignee = zsl.compile("담당자: ${event::assignee ?? '미지정'}")

assignee.evaluate({ event: { assignee: 'kim' } }) // '담당자: kim'
assignee.evaluate({ event: {} }) // '담당자: 미지정'
assignee.evaluate({ event: { assignee: null } }) // '담당자: 미지정'
```
