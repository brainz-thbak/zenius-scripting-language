# 경로 연산자

컨텍스트에서 경로가 가리키는 값을 읽고, 값이 저장되어 있는지 확인한다. [경로 연산자 ADR](adr/0016-context-path-operator.md)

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

## 오류

| 오류 코드                                                                             | 발생 조건과 범위                                                                                                                     |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| [`EXPECTED_PATH_SEGMENT`](api-reference/error-codes.md#zslexpectedpathsegmenterror)   | `::` 뒤의 토큰이 구간이 될 수 없으면 그 토큰을 가리킨다. 입력이 끝나거나 `::` 앞뒤에 공백이 있으면 `::`를 가리킨다.                  |
| [`EXPECTED_PATH_ARGUMENT`](api-reference/error-codes.md#zslexpectedpathargumenterror) | `EXIST`의 괄호 안이 경로 하나가 아니면 경로가 아닌 첫 인자를 가리킨다. 인자가 없으면 `EXIST(...)` 전체를 가리킨다.                   |
| [`INVALID_PATH_KEY_TYPE`](api-reference/error-codes.md#zslinvalidpathkeytypeerror)    | 계산 구간이 문자열이 아닌 값으로 평가되면 괄호를 포함한 계산 구간을 가리킨다.                                                        |
| [`INVALID_PATH_RESULT`](api-reference/error-codes.md#zslinvalidpathresulterror)       | 값 조회의 최종값이 객체, 배열 또는 유한하지 않은 숫자처럼 반환할 수 없는 값이면 경로 전체를 가리킨다. `EXIST`에서는 발생하지 않는다. |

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
