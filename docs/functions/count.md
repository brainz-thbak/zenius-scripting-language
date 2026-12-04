# COUNT

경로가 가리키는 배열의 항목 수를 센다.

## 호출 형식

```text
COUNT(path)
```

인자는 정확히 한 개다. 반환값은 `number`다. `COUNT`는 등록 함수가 아닌 경로 전용 구문이다. [목록 연산](../path.md#목록-연산)

| 인자   | 규칙                                                    |
| ------ | ------------------------------------------------------- |
| `path` | 괄호로 감싸지 않은 경로다. 경로의 값은 배열이어야 한다. |

배열의 `length`를 반환하고 항목의 종류는 검사하지 않는다. 객체, 배열, `null` 항목도 센다. 이름은 Excel `COUNT`의 의미를 따르지 않는다. Excel `COUNT`는 숫자 셀만 센다.

경로의 값이 배열이 아니면 오류다. 경로를 조회할 수 없거나 값이 `null`인 경우도 포함된다. 필드가 빠질 수 있으면 `EXIST`로 먼저 확인한다. [`EXIST`](exist.md)

| 컨텍스트                                | 표현식                | 결과                  |
| --------------------------------------- | --------------------- | --------------------- |
| `{ event: { ips: ['a', 'b'] } }`        | `COUNT(event::ips)`   | `2`                   |
| `{ event: { ips: [] } }`                | `COUNT(event::ips)`   | `0`                   |
| `{ event: { users: [{ name: 'a' }] } }` | `COUNT(event::users)` | `1`                   |
| `{ event: {} }`                         | `COUNT(event::ips)`   | `INVALID_LIST_TARGET` |

## 오류

| 오류 코드                | 발생 조건과 범위                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| `EXPECTED_PATH_ARGUMENT` | 컴파일할 때 첫 인자가 괄호로 감싸지 않은 경로가 아니면 그 인자를 가리킨다. 인자 수 오류보다 먼저다. |
| `INVALID_ARGUMENT_COUNT` | 컴파일할 때 인자가 한 개가 아니면 호출 전체를 가리킨다.                                             |
| `INVALID_LIST_TARGET`    | 경로의 값이 배열이 아니면 경로를 가리킨다.                                                          |

[오류 클래스와 코드](../api-reference/error-codes.md)

## 예제

```js
import { ZSL } from '@zenius/zsl'

const template = new ZSL().compile(
  "${EXIST(event::ips) ? 'IP ' + COUNT(event::ips) + '개' : 'IP 없음'}",
)

template.evaluate({ event: { ips: ['192.0.2.1', '192.0.2.2'] } }) // 'IP 2개'
template.evaluate({ event: {} }) // 'IP 없음'
```
