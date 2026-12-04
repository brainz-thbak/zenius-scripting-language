# 경로 연산자

컨텍스트에서 경로가 가리키는 값을 읽고, 값이 저장되어 있는지 확인하고, 배열 값의 항목을 세거나 잇거나 찾는다. [경로 연산자 ADR](adr/0016-context-path-operator.md) · [목록 연산 ADR](adr/0023-list-operations.md)

## 값 조회

```text
contextKey::propertyName::...
```

경로는 구간을 `::`로 이어 쓴다. 첫 구간은 컨텍스트의 최상위 키이고 구간은 두 개 이상이다. `::` 앞뒤에는 공백을 둘 수 없다.

| 구간                  | 예                     | 읽는 키                                         |
| --------------------- | ---------------------- | ----------------------------------------------- |
| 식별자                | `event::severity`      | `severity`                                      |
| 문자열 리터럴         | `event::'source ip'`   | `source ip`                                     |
| `true`·`false`·`null` | `event::null`          | `null`                                          |
| 괄호로 감싼 표현식    | `event::(keys::field)` | 표현식이 평가된 문자열. 첫 구간에는 쓸 수 없다. |

식별자는 ASCII 영문자와 `_`로 시작하고 영문자, 숫자, `_`로 이어진다. 공백, 기호, 비ASCII 문자가 든 키와 배열 인덱스는 문자열 리터럴로 쓴다. `'이벤트'::'심각도'`, `event::entries::'0'::count` 숫자 리터럴은 구간이 될 수 없다.

경로는 피연산자이므로 모든 연산자보다 먼저 묶인다. `-event::delta`는 `-(event::delta)`다. 조건 연산자와 함께 쓸 수 있다. `ok ? event::a : 0`

### 반환값

마지막 구간의 값이 문자열, 불리언, `null`, 유한한 `number` 또는 `bigint`이면 그대로 반환한다. `bigint`는 값의 크기와 관계없이 `bigint`로 유지하며 템플릿에서는 10진 정수 문자열로 출력한다. 경로를 조회할 수 없으면 `null`을 반환한다. 속성이 없거나 마지막 값이 `undefined`인 경우도 포함된다. [데이터 접근 규칙](language.md#데이터-접근) · [컨텍스트 값 조회의 `bigint` 반환 ADR](adr/0015-context-bigint-values.md)

계산 구간은 앞 구간부터 차례로 조회하다가 그 구간에 이르면 평가한다. 앞 구간에서 경로를 조회할 수 없게 되어도 평가한다.

## 존재 확인

```text
EXIST(contextKey::propertyName::...)
```

`EXIST`는 괄호 안에 경로 하나만 받는다. 경로의 값을 반환하지 않고 마지막 구간에 값이 저장되어 있는지 불리언으로 반환한다. `EXIST`는 등록 함수가 아니다.

- 마지막 속성에 `undefined` 이외의 값이 저장되어 있으면 `true`를 반환한다. `null`, `false`, `0`, 빈 문자열, 객체와 배열도 값이 있는 경우에 해당한다.
- 경로를 조회할 수 없거나 마지막 값이 `undefined`이면 `false`를 반환한다.

## 목록 연산

```text
COUNT(contextKey::propertyName::...)
JOIN(contextKey::propertyName::..., separator)
CONTAINS(contextKey::propertyName::..., value)
```

목록 연산은 첫 인자로 괄호로 감싸지 않은 경로 하나를 받아 그 경로의 배열을 다룬다. `EXIST`처럼 등록 함수가 아니며, 이름은 Excel 함수의 의미를 따르지 않는다. 배열은 값이 되지 않으므로 배열을 템플릿에 직접 출력하거나 `==`로 비교할 수 없다.

| 구문                 | 반환                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `COUNT(경로)`        | 배열의 항목 수를 숫자로 반환한다. 항목의 종류는 검사하지 않는다.                            |
| `JOIN(경로, 구분자)` | 각 항목을 템플릿 출력 규칙으로 문자열로 바꿔 구분자로 이어 붙인다. 빈 배열은 빈 문자열이다. |
| `CONTAINS(경로, 값)` | 배열에 `==`의 규칙으로 값과 같은 항목이 있으면 `true`, 없으면 `false`를 반환한다.           |

- 경로의 값이 배열이 아니면 오류다. 경로를 조회할 수 없거나 값이 `null`인 경우도 포함된다. 필드가 빠질 수 있으면 `EXIST(event::ips) ? JOIN(event::ips, ', ') : ''`처럼 쓴다.
- `JOIN`과 `CONTAINS`는 항목에 값 조회의 반환값 규칙을 적용한다. 항목은 문자열, 불리언, `null`, 유한한 `number`, `bigint`여야 한다. 객체나 배열 항목은 오류다. 빈 칸과 접근자 항목은 `null`이다.
- `JOIN`의 구분자는 문자열이어야 한다. `null` 항목은 `null`로 출력된다. 이어 붙인 길이가 `maxOutputLength`를 넘으면 `OUTPUT_LENGTH_LIMIT_EXCEEDED`를 던진다.
- `CONTAINS`는 일치하는 항목을 찾기 전에 모든 항목을 검사한다. `CONTAINS(event::ids, '1')`은 숫자 `1`만 있는 배열에서 `false`다.
- 경로를 조회한 뒤 둘째 인자를 평가하고, 그다음 항목을 검사한다. `JOIN`은 항목을 하나씩 검사하며 이어 붙이므로, 출력 한도를 넘으면 뒤 항목을 검사하지 않고 중단한다.
- 첫 인자가 경로가 아니면 인자 수와 관계없이 `EXPECTED_PATH_ARGUMENT`를 보고한다. `JOIN('x')`는 `'x'` 범위의 `EXPECTED_PATH_ARGUMENT`다.

## 오류

| 오류 코드                                                                             | 발생 조건과 범위                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`EXPECTED_PATH_SEGMENT`](api-reference/error-codes.md#zslexpectedpathsegmenterror)   | `::` 뒤의 토큰이 구간이 될 수 없으면 그 토큰을 가리킨다. 입력이 끝나거나 `::` 앞뒤에 공백이 있으면 `::`를 가리킨다.                                                                                                                                                                                            |
| [`EXPECTED_PATH_ARGUMENT`](api-reference/error-codes.md#zslexpectedpathargumenterror) | `EXIST`의 괄호 안이 경로 하나가 아니면 경로가 아닌 첫 인자를 가리킨다. 인자가 없으면 `EXIST(...)` 전체를 가리킨다. 목록 연산의 첫 인자가 괄호로 감싸지 않은 경로가 아니면 그 인자를 가리킨다.                                                                                                                  |
| [`INVALID_ARGUMENT_COUNT`](api-reference/error-codes.md#zslinvalidargumentcounterror) | 목록 연산의 인자 수가 `COUNT` 1개, `JOIN`과 `CONTAINS` 2개와 다르면 호출 전체를 가리킨다.                                                                                                                                                                                                                      |
| [`INVALID_ARGUMENT_TYPE`](api-reference/error-codes.md#zslinvalidargumenttypeerror)   | `JOIN`의 구분자가 문자열이 아니면 둘째 인자를 가리킨다.                                                                                                                                                                                                                                                        |
| [`INVALID_LIST_TARGET`](api-reference/error-codes.md#zslinvalidlisttargeterror)       | 목록 연산의 경로 값이 배열이 아니면 경로를 가리킨다. 경로를 조회할 수 없거나 값이 `null`인 경우도 포함된다.                                                                                                                                                                                                    |
| [`INVALID_LIST_ITEM`](api-reference/error-codes.md#zslinvalidlistitemerror)           | `JOIN`이나 `CONTAINS`의 항목이 반환할 수 없는 값이면 경로를 가리킨다. 오류의 `index`에 항목의 인덱스를 담는다.                                                                                                                                                                                                 |
| [`INVALID_PATH_KEY_TYPE`](api-reference/error-codes.md#zslinvalidpathkeytypeerror)    | 계산 구간이 문자열이 아닌 값으로 평가되면 괄호를 포함한 계산 구간을 가리킨다.                                                                                                                                                                                                                                  |
| [`INVALID_PATH_RESULT`](api-reference/error-codes.md#zslinvalidpathresulterror)       | 값 조회의 최종값이 객체, 배열 또는 유한하지 않은 숫자처럼 반환할 수 없는 값이면 경로 전체를 가리킨다. `EXIST`와 목록 연산의 대상 경로 끝에서는 발생하지 않는다. 계산 구간이나 목록 연산의 둘째 인자 안에 쓴 값 조회에는 적용된다. `COUNT(event::(event::ids))`에서 `event::ids`가 배열이면 그 경로에 발생한다. |

`::`나 `(`가 뒤따르지 않는 식별자는 이름 범위에 `MISSING_CALL_OPENING_PAREN`을 보고한다. 최상위 키 하나만 조회하는 경로는 없다.

## 예제

이벤트의 심각도와 출발지 IP를 템플릿에 삽입한다. 담당자가 없거나 값이 `null`이면 `미지정`을 출력한다.

```js
import { ZSL } from '@zenius/zsl'

const zsl = new ZSL()
const context = {
  event: { severity: 6, source: { ip: '192.0.2.1' } },
}

const event = zsl.compile(
  '심각도: ${event::severity}, IP: ${event::source::ip}',
)
console.log(event.evaluate(context)) // 심각도: 6, IP: 192.0.2.1

const assignee = zsl.compile("담당자: ${event::assignee ?? '미지정'}")
console.log(assignee.evaluate(context)) // 담당자: 미지정
console.log(assignee.evaluate({ event: { assignee: null } })) // 담당자: 미지정

const recordId = zsl.compile('ID: ${event::id}')
console.log(recordId.evaluate({ event: { id: 9007199254740993n } })) // ID: 9007199254740993
```

저장된 `null`과 경로 누락을 구분하려면 `EXIST`를 사용한다. `ip`에 `null`이 저장된 경우에도 `있음`을 출력한다.

```js
import { ZSL } from '@zenius/zsl'

const template = new ZSL().compile(
  "IP 속성: ${EXIST(event::source::ip) ? '있음' : '없음'}",
)

console.log(template.evaluate({ event: { source: { ip: '192.0.2.1' } } })) // IP 속성: 있음
console.log(template.evaluate({ event: { source: { ip: null } } })) // IP 속성: 있음
console.log(template.evaluate({ event: { source: {} } })) // IP 속성: 없음
```

출발지 IP 목록의 개수와 목록을 출력하고 특정 IP가 있는지 확인한다. IP 목록이 없으면 `없음`을 출력한다.

```js
import { ZSL } from '@zenius/zsl'

const zsl = new ZSL()
const ips = zsl.compile(
  "IP ${EXIST(event::ips) ? COUNT(event::ips) + '개: ' + JOIN(event::ips, ', ') : '없음'}",
)

console.log(ips.evaluate({ event: { ips: ['192.0.2.1', '192.0.2.2'] } })) // IP 2개: 192.0.2.1, 192.0.2.2
console.log(ips.evaluate({ event: {} })) // IP 없음

const watched = zsl.compile(
  "${CONTAINS(event::ips, '192.0.2.2') ? '감시 대상' : '일반'}",
)
console.log(watched.evaluate({ event: { ips: ['192.0.2.1', '192.0.2.2'] } })) // 감시 대상
```
