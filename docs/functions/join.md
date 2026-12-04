# JOIN

경로가 가리키는 배열의 항목을 구분자로 이어 붙인 문자열을 만든다.

## 호출 형식

```text
JOIN(path, separator)
```

인자는 정확히 두 개다. 반환값은 문자열이다. `JOIN`은 등록 함수가 아닌 경로 전용 구문이다. [목록 연산](../path.md#목록-연산)

| 인자        | 규칙                                                    |
| ----------- | ------------------------------------------------------- |
| `path`      | 괄호로 감싸지 않은 경로다. 경로의 값은 배열이어야 한다. |
| `separator` | 문자열로 평가되는 표현식이다.                           |

각 항목을 템플릿 출력 규칙으로 문자열로 바꿔 이어 붙인다. 빈 배열은 빈 문자열이다. [템플릿 출력 규칙](../language.md#템플릿)

- 항목은 문자열, 불리언, `null`, 유한한 `number`, `bigint`여야 한다. 객체나 배열 항목은 오류다. `null` 항목과 배열의 빈 칸은 `null`로 출력된다.
- 경로를 조회한 뒤 구분자를 평가하고, 그다음 항목을 앞에서부터 하나씩 검사하며 이어 붙인다.
- 이어 붙인 길이가 인스턴스의 `maxOutputLength`를 넘으면 그 자리에서 `OUTPUT_LENGTH_LIMIT_EXCEEDED`를 던지고 뒤 항목은 검사하지 않는다. [입출력 길이 제한](../api-reference/zsl-options.md)

| 컨텍스트                                | 표현식                     | 결과                             |
| --------------------------------------- | -------------------------- | -------------------------------- |
| `{ event: { ips: ['a', 'b'] } }`        | `JOIN(event::ips, ', ')`   | `'a, b'`                         |
| `{ event: { tags: ['a', null, 1] } }`   | `JOIN(event::tags, '/')`   | `'a/null/1'`                     |
| `{ event: { ips: [] } }`                | `JOIN(event::ips, ', ')`   | `''`                             |
| `{ event: { users: [{ name: 'a' }] } }` | `JOIN(event::users, ', ')` | `INVALID_LIST_ITEM`, `index` `0` |

## 오류

| 오류 코드                      | 발생 조건과 범위                                                                                    |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| `EXPECTED_PATH_ARGUMENT`       | 컴파일할 때 첫 인자가 괄호로 감싸지 않은 경로가 아니면 그 인자를 가리킨다. 인자 수 오류보다 먼저다. |
| `INVALID_ARGUMENT_COUNT`       | 컴파일할 때 인자가 두 개가 아니면 호출 전체를 가리킨다.                                             |
| `INVALID_LIST_TARGET`          | 경로의 값이 배열이 아니면 경로를 가리킨다. 경로를 조회할 수 없거나 값이 `null`인 경우도 포함된다.   |
| `INVALID_ARGUMENT_TYPE`        | 구분자가 문자열이 아니면 둘째 인자를 가리킨다.                                                      |
| `INVALID_LIST_ITEM`            | 항목이 허용되지 않는 값이면 경로를 가리킨다. 오류의 `index`에 항목의 인덱스를 담는다.               |
| `OUTPUT_LENGTH_LIMIT_EXCEEDED` | 이어 붙인 길이가 `maxOutputLength`를 넘는다. 소스 범위가 없다.                                      |

[오류 클래스와 코드](../api-reference/error-codes.md)

## 예제

IP 목록이 없을 수 있으면 `EXIST`로 먼저 확인한다. [`EXIST`](exist.md)

```js
import { ZSL } from '@zenius/zsl'

const template = new ZSL().compile(
  "IP: ${EXIST(event::ips) ? JOIN(event::ips, ', ') : '없음'}",
)

template.evaluate({ event: { ips: ['192.0.2.1', '192.0.2.2'] } }) // 'IP: 192.0.2.1, 192.0.2.2'
template.evaluate({ event: {} }) // 'IP: 없음'
```
