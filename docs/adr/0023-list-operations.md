# 0023 목록 연산 구문

이 ADR은 [alpha.23 로드맵](../roadmap/0.1.0-alpha/alpha.23.md)이 해당 버전에서 결정하기로 한 목록 연산의 표기, 배열 값의 범위, 항목의 타입을 정한다.

- 로드맵의 "객체 배열에서 필드 하나를 뽑아 이어 붙이는 방법"은 이 버전에서 정하지 않는다. alpha.23은 원시값 항목의 배열만 다룬다. 필드 추출은 이후 로드맵에서 정한다.
- 로드맵 확인 기준 중 "배열이 아닌 값에 목록 연산을 적용하면 해당 피연산자 또는 인자의 범위에 검사 오류"를 구체화한다. 오류는 경로 범위의 `INVALID_LIST_TARGET`이다.
- [ADR 0016](0016-context-path-operator.md)의 경로 최종값 규칙은 유지한다. 경로 끝의 배열을 값으로 조회하면 계속 `INVALID_PATH_RESULT`를 보고한다.

## 배경

값의 종류는 문자열, `number`, `bigint`, 불리언, `null`이다. 경로의 최종값이 배열이나 객체이면 경로 범위에 `INVALID_PATH_RESULT`를 보고한다. 등록 함수는 평가된 값을 인자로 받으므로 배열을 받을 수 없다. [경로 연산자](../path.md) · [등록 함수](../../src/functions/functions.ts)

`EXIST(경로)`는 등록 함수가 아닌 전용 구문이다. 경로를 값으로 평가하지 않고 마지막 구간까지 조회한 뒤 불리언을 반환한다. [ADR 0016](0016-context-path-operator.md)

## 결정

### 문법

- 목록 연산은 `EXIST`처럼 첫 인자로 경로 하나를 받는 전용 구문이다. 함수 등록 목록에 넣지 않는다.

  | 구문                 | 반환                                                                        |
  | -------------------- | --------------------------------------------------------------------------- |
  | `COUNT(경로)`        | 배열의 항목 수를 `number`로 반환한다.                                       |
  | `JOIN(경로, 구분자)` | 각 항목을 템플릿 출력 규칙으로 문자열로 바꿔 구분자로 이어 붙인 문자열이다. |
  | `CONTAINS(경로, 값)` | 배열에 값과 같은 항목이 있으면 `true`, 없으면 `false`다.                    |

- 이름은 Excel 함수의 의미를 따르지 않는다. Excel `COUNT`는 숫자 셀만 세지만 ZSL `COUNT`는 모든 항목을 센다.
- 첫 인자는 괄호로 감싸지 않은 경로여야 한다. 경로가 아니면 첫 인자 범위에 `EXPECTED_PATH_ARGUMENT`를 보고한다.
- 인자 수가 `COUNT` 1개, `JOIN`과 `CONTAINS` 2개와 다르면 호출 전체 범위에 `INVALID_ARGUMENT_COUNT`를 보고한다. `functionName`은 구문 이름이다.
- 배열은 값의 종류가 되지 않는다. 배열을 템플릿에 직접 출력하거나 `==`로 비교하는 구문은 없다.

### AST

- 목록 연산은 `{ kind: 'list', name, path, args, span }` 노드다. `name`은 `'COUNT'`, `'JOIN'`, `'CONTAINS'` 중 하나이고, `path`는 경로 노드, `args`는 경로를 뺀 나머지 인자다. `call` 노드를 쓰지 않는다. [공개 API](../api.md#ast-조회)

### 평가

- 경로를 [데이터 접근 규칙](../language.md#데이터-접근)으로 조회한다. 조회한 값이 배열이 아니면 경로 범위에 `INVALID_LIST_TARGET`을 보고한다. 조회할 수 없는 경로, `undefined`, 저장된 `null`도 같다.
- 대상을 확인한 뒤 둘째 인자를 평가한다. `JOIN`의 구분자가 문자열이 아니면 둘째 인자 범위에 `INVALID_ARGUMENT_TYPE`을 보고한다. `CONTAINS`의 값은 종류를 제한하지 않는다.
- 항목은 0부터 `length - 1`까지의 인덱스를 자체 데이터 속성 규칙으로 읽는다. 빈 칸, 접근자, `undefined`는 `null`이다.
- `COUNT`는 항목을 검사하지 않고 `length`를 반환한다.
- `JOIN`과 `CONTAINS`는 각 항목에 경로 최종값 규칙을 적용한다. 항목은 문자열, 불리언, `null`, 유한한 `number`, `bigint`여야 한다. 객체, 배열과 그 밖의 값이면 경로 범위에 `INVALID_LIST_ITEM`을 보고하고 항목의 인덱스를 담는다.
- `JOIN`은 항목을 [템플릿 출력 규칙](../language.md)으로 문자열로 바꾼다. `null` 항목은 `'null'`이다. 이어 붙인 길이가 인스턴스의 `maxOutputLength`를 넘으면 그 자리에서 `OUTPUT_LENGTH_LIMIT_EXCEEDED`를 던지고 평가를 중단한다. 빈 배열은 빈 문자열이다.
- `CONTAINS`는 모든 항목을 검사한 뒤 `==`의 규칙으로 값과 비교한다. 일치하는 항목의 위치와 관계없이 허용되지 않는 항목이 있으면 오류다.

### 오류

| 코드                  | 계열 | 상황                                                  | 범위 |
| --------------------- | ---- | ----------------------------------------------------- | ---- |
| `INVALID_LIST_TARGET` | 검사 | 목록 연산의 경로 값이 배열이 아님. 누락과 `null` 포함 | 경로 |
| `INVALID_LIST_ITEM`   | 검사 | `JOIN`·`CONTAINS`의 항목이 허용되지 않는 값           | 경로 |

`EXPECTED_PATH_ARGUMENT`, `INVALID_ARGUMENT_COUNT`, `INVALID_ARGUMENT_TYPE`, `OUTPUT_LENGTH_LIMIT_EXCEEDED`는 기존 코드를 쓴다.

## 근거와 결과

배열을 값의 종류로 추가하면 템플릿 출력, `==`, `??`, 조건식, 기존 함수의 인자에 배열 규칙을 모두 새로 정해야 한다. 경로를 받는 전용 구문은 배열을 경로 조회 안에서만 다루므로 기존 값 규칙이 바뀌지 않는다. 로드맵의 "경로 연산자가 배열을 반환할 수 있는 경우"는 생기지 않는다. 대신 첫 인자는 컨텍스트 경로여야 하며 계산한 배열에는 목록 연산을 적용할 수 없다. 지금은 배열을 만드는 표현식이 없다.

연산자 표기는 기존 연산자와 겹치지 않는 기호와 우선순위를 새로 정해야 하고, 피연산자가 배열이 되므로 값 종류 문제가 함께 생긴다.

필드가 빠진 이벤트에서 `COUNT(event::ips) == 0`이 오류 없이 `true`가 되지 않도록 누락과 `null`을 오류로 보고한다. 이는 [ADR 0022](0022-num-date-conversion.md)가 `null` 입력을 오류로 정한 근거와 같다. 경로 자리에는 `??`를 쓸 수 없으므로 대체값은 `EXIST(event::ips) ? JOIN(event::ips, ', ') : ''`처럼 쓴다. 나중에 누락을 빈 배열로 취급하도록 완화해도 기존 템플릿은 그대로 동작한다.

항목에 경로 최종값 규칙을 적용하면 항목 규칙을 새로 만들지 않는다. `null`을 건너뛰면 `COUNT`가 센 항목 수와 `JOIN`에 보이는 항목 수가 달라지고, 객체를 건너뛰면 데이터 문제가 드러나지 않는다. 객체 항목을 오류로 두므로 필드 추출을 나중에 추가해도 기존 템플릿과 호환된다. `CONTAINS`가 모든 항목을 먼저 검사하면 같은 데이터의 오류 여부가 항목 순서에 따라 달라지지 않는다.

`INVALID_PATH_RESULT`는 경로 최종값이 배열이라서 반환할 수 없다는 뜻이다. 목록 연산에서 같은 코드를 쓰면 배열이 아니라서 생긴 오류와 원인이 반대가 되므로 목록 전용 코드를 둔다.

`JOIN`은 `+` 문자열 연결과 같이 큰 문자열을 만들 수 있으므로 같은 출력 한도를 적용한다.

## 확인 사례

| 표현식 또는 동작                                                                               | 기대 결과                                   |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `{ event: { ips: ['192.0.2.1', '192.0.2.2'] } }`에서 `COUNT(event::ips)`                       | 숫자 `2`                                    |
| 같은 컨텍스트에서 `JOIN(event::ips, ', ')`                                                     | 문자열 `192.0.2.1, 192.0.2.2`               |
| 같은 컨텍스트에서 `CONTAINS(event::ips, '192.0.2.2')`                                          | `true`                                      |
| `{ event: { ips: [] } }`에서 `COUNT(event::ips)`, `JOIN(event::ips, ', ')`                     | 각각 숫자 `0`, 빈 문자열                    |
| `{ event: { tags: ['a', null, 1] } }`에서 `JOIN(event::tags, '/')`                             | 문자열 `a/null/1`                           |
| `{ event: { ids: [1, 2] } }`에서 `CONTAINS(event::ids, '1')`                                   | `false`                                     |
| `{ event: { ips: 'a' } }`, `{ event: { ips: null } }`, `{ event: {} }`에서 `COUNT(event::ips)` | 경로 범위에 `INVALID_LIST_TARGET`           |
| `{ event: {} }`에서 `EXIST(event::ips) ? JOIN(event::ips, ', ') : '-'`                         | 문자열 `-`                                  |
| `{ event: { users: [{ name: 'a' }] } }`에서 `JOIN(event::users, ', ')`                         | 경로 범위에 `INVALID_LIST_ITEM`, 인덱스 `0` |
| 같은 컨텍스트에서 `COUNT(event::users)`                                                        | 숫자 `1`                                    |
| `{ event: { ids: [1, {}] } }`에서 `CONTAINS(event::ids, 1)`                                    | 경로 범위에 `INVALID_LIST_ITEM`, 인덱스 `1` |
| `{ event: { ips: ['a'] } }`에서 `JOIN(event::ips, 1)`                                          | 둘째 인자 범위에 `INVALID_ARGUMENT_TYPE`    |
| `COUNT('a')`, `JOIN((event::ips), ', ')`                                                       | 첫 인자 범위에 `EXPECTED_PATH_ARGUMENT`     |
| `COUNT()`, `JOIN(event::ips)`, `CONTAINS(event::ips, 'a', 'b')`                                | 호출 전체 범위에 `INVALID_ARGUMENT_COUNT`   |
| `maxOutputLength`보다 긴 결과를 만드는 `JOIN`                                                  | `OUTPUT_LENGTH_LIMIT_EXCEEDED`              |
| `{ event: { ips: ['a'] } }`에서 `${event::ips}`                                                | 경로 범위에 `INVALID_PATH_RESULT`           |
