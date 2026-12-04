# 0016 컨텍스트 경로 연산자

이 ADR은 컨텍스트 조회를 `GET`·`EXIST` 함수 호출에서 경로 연산자 `::`로 옮긴다. [alpha.20 로드맵](../roadmap/0.1.0-alpha/alpha.20.md)

- [ADR 0004](0004-get-result-values.md)의 최종값 규칙을 경로 조회에 옮기고, 오류 코드를 `INVALID_FUNCTION_RESULT`에서 `INVALID_PATH_RESULT`로 대체한다. `bigint` 최종값은 [ADR 0015](0015-context-bigint-values.md)를 따른다.
- [ADR 0007](0007-get-context-consumer-responsibility.md)의 소비처 책임은 경로 조회에 그대로 적용한다.
- [ADR 0010](0010-builtin-function-calls.md)의 함수 호출 문법은 유지하고, `EXIST`를 등록 함수가 아닌 전용 구문으로 둔다.
- [ADR 0014](0014-unary-minus-operator.md)의 "단항 `-`는 모든 이항 연산자보다 강하게 묶는다"를 보완한다. 경로는 이항 연산자가 아니라 피연산자 구문이므로 단항 `-`보다 먼저 묶인다.
- alpha.20 로드맵 확인 기준 중 `EXIST('event', 'severity')`가 `UNKNOWN_FUNCTION`을 보고한다는 항목을 대체한다. `GET('event', 'severity')`의 `UNKNOWN_FUNCTION` 기준은 유지한다.

## 배경

`GET`과 `EXIST`는 경로를 문자열 인자로 받았다. 경로가 길어질수록 따옴표와 쉼표가 늘고, 인자가 두 개 이상이어야 하는 제약은 문법이 아닌 검사기에서 확인했다. 언어 명세는 점 표기와 대괄호 표기의 직접 속성 접근을 제외한다. [언어 명세](../language.md#데이터-접근)

## 결정

### 문법

- 경로는 구간을 `::`로 이은 피연산자 구문이다. 구간은 두 개 이상이다. 첫 구간이 컨텍스트의 최상위 키다. 렉서는 `::`를 하나의 토큰으로 읽으므로 조건 연산자 `? :`와 함께 쓸 수 있다. `x ? event::a : 0`
- `::` 앞뒤에는 공백을 둘 수 없다. 경로는 공백 없이 이어진 하나의 단위로 쓴다. `event :: a`, `event:: a`, `event ::a`는 문법 오류다.
- 구간은 ASCII 식별자, 문자열 리터럴, `true`·`false`·`null` 중 하나다. 경로 구간 자리의 `true`·`false`·`null`은 같은 이름의 키다. 공백·기호·비ASCII 문자가 든 키는 문자열 리터럴로 쓴다. `event::'source ip'`, `'이벤트'::'심각도'`
- 배열 항목은 문자열 리터럴로 가리킨다. `event::entries::'0'::count` 숫자 리터럴 구간은 문법 오류다.
- 둘째 구간부터는 괄호로 감싼 표현식을 쓸 수 있다. 표현식은 문자열로 평가돼야 한다. `event::(keys::field)` 첫 구간은 계산할 수 없다.
- `::`나 `(`가 뒤따르지 않는 식별자는 지금처럼 이름 범위에 `MISSING_CALL_OPENING_PAREN`을 보고한다. 최상위 키 하나만 조회하는 경로는 없다.
- 경로는 단항 `-`보다 먼저 묶인다. `-event::delta`는 `-(event::delta)`다.
- 존재 확인은 `EXIST(경로)` 전용 구문이다. 괄호 안에는 경로 하나만 온다. `EXIST`는 함수 등록 목록에 없다.
- `GET`은 함수 등록 목록과 EBNF에서 제거한다. `GET(...)`은 이름 범위에 `UNKNOWN_FUNCTION`을 보고한다.

### AST

- 경로는 `{ kind: 'path', segments, span }` 노드다. `segments[0]`이 최상위 키다. 구간은 `{ kind: 'name', name, span }` 또는 `{ kind: 'computed', expression, span }`이다. 계산 구간의 `span`은 괄호를 포함한다. [공개 API](../api.md#ast-조회)
- 존재 확인은 `{ kind: 'exist', path, span }` 노드다. `call` 노드를 쓰지 않는다.

### 평가

- 구간을 앞에서부터 차례로 조회한다. 계산 구간은 그 구간을 조회할 차례에 평가한다. 속성 조회는 현재 데이터 접근 규칙을 유지한다. 자체 데이터 속성만 읽고 getter를 호출하지 않으며, 정확히 일치하는 키가 없으면 NFC로 정규화한 이름을 비교한다. [데이터 접근 명세](../language.md#데이터-접근)
- 조회할 수 없는 경로와 `undefined`는 `null`이다.
- 최종값은 문자열, 불리언, `null`, 유한한 숫자, `bigint`여야 한다. 그 밖의 값이면 경로 범위에 `INVALID_PATH_RESULT`를 보고한다.
- `EXIST(경로)`는 마지막 구간에 `undefined`가 아닌 값이 저장돼 있으면 `true`, 아니면 `false`다. 저장된 `null`, 객체, 배열도 `true`다. 계산 구간은 값 조회와 같이 평가한다.

### 오류

| 코드                     | 계열 | 상황                                                                            | 범위                                                      |
| ------------------------ | ---- | ------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `EXPECTED_PATH_SEGMENT`  | 문법 | `::` 뒤에 구간이 없거나 숫자 리터럴 등 구간이 될 수 없는 토큰. `::` 앞뒤의 공백 | `::` 뒤의 토큰. 입력이 끝나거나 공백이 있으면 `::`        |
| `EXPECTED_PATH_ARGUMENT` | 문법 | `EXIST`의 괄호 안이 경로 하나가 아님. `EXIST('event', 'ip')` 포함               | 경로가 아닌 첫 인자. 인자가 없으면 `EXIST(...)` 호출 전체 |
| `INVALID_PATH_KEY_TYPE`  | 검사 | 계산 구간이 문자열이 아닌 값으로 평가됨                                         | 계산 구간                                                 |
| `INVALID_PATH_RESULT`    | 검사 | 경로의 최종값이 반환할 수 없는 값                                               | 경로                                                      |

## 근거와 결과

`::`는 점 표기 제외 원칙을 유지하면서 컨텍스트 경로 전용 문법임을 드러낸다. 점은 숫자 리터럴의 소수점과 겹친다. 구간을 식별자와 문자열로 제한하면 렉서의 식별자 규칙을 바꾸지 않고도 `GET`이 읽던 모든 키를 표현할 수 있다. 계산 구간은 `GET`의 동적 키 조회를 그대로 옮긴다. `::` 앞뒤 공백을 막아 경로가 한눈에 하나의 단위로 읽히게 하고, 조건 연산자의 `:` 주변 공백과 구별되게 한다.

경로를 두 구간 이상으로 두는 것은 `GET`의 범위와 같다. 단독 식별자를 최상위 키 조회로 받으면 오타나 괄호가 빠진 함수 이름이 오류 없이 `null`이 된다. 나중에 단독 조회를 허용하는 변경은 기존 표현식과 호환된다.

`EXIST`는 이름을 유지해 `EXIST('event', 'ip')`를 `EXIST(event::ip)`로 기계적으로 옮길 수 있게 한다. 옛 형태에는 `UNKNOWN_FUNCTION` 대신 경로를 요구하는 오류를 보고한다.

`GET`이 쓰던 `INVALID_FUNCTION_RESULT`와 `INVALID_ARGUMENT_TYPE`은 `functionName` 필드를 담는다. 경로에는 함수 이름이 없으므로 경로 전용 코드를 둔다. `GET`과 `EXIST` 제거는 기존 표현식과 호환되지 않는다. 기존 문서, 웹사이트 예제와 테스트의 호출은 같은 버전에서 경로 연산자로 바꾼다.

평평한 구간 배열은 최상위 키가 값이 아니라는 결정과 맞고, 경로 전체를 한 노드로 다루므로 `EXIST`의 인자와 `INVALID_PATH_RESULT`의 범위가 노드 하나로 정해진다.

## 확인 사례

| 표현식 또는 동작                                                                   | 기대 결과                                |
| ---------------------------------------------------------------------------------- | ---------------------------------------- |
| `{ event: { severity: 6 } }`로 `${event::severity}` 평가                           | 문자열 `6`                               |
| `{ event: { 'source ip': 'a' } }`로 `${event::'source ip'}` 평가                   | 문자열 `a`                               |
| `{ event: { null: 1 } }`로 `${event::null}` 평가                                   | 문자열 `1`                               |
| `{ event: { entries: [{ count: 2 }] } }`로 `${event::entries::'0'::count}` 평가    | 문자열 `2`                               |
| `{ keys: { f: 'severity' }, event: { severity: 6 } }`로 `${event::(keys::f)}` 평가 | 문자열 `6`                               |
| `{ event: { delta: 5 } }`로 `${-event::delta}` 평가                                | 문자열 `-5`                              |
| `{ event: { assignee: null } }`와 빈 컨텍스트로 `${EXIST(event::assignee)}` 평가   | 각각 문자열 `true`, `false`              |
| `{ event: { tags: ['a'] } }`로 `${event::tags}` 평가                               | 경로 범위에 `INVALID_PATH_RESULT`        |
| `{ event: { severity: 6 } }`로 `${event::(1)}` 평가                                | 계산 구간 범위에 `INVALID_PATH_KEY_TYPE` |
| `${event::0}`, `${event::}` 컴파일                                                 | `EXPECTED_PATH_SEGMENT`                  |
| `${event :: severity}`, `${event:: severity}` 컴파일                               | `::` 범위에 `EXPECTED_PATH_SEGMENT`      |
| `${EXIST('event', 'ip')}` 컴파일                                                   | 첫 인자 범위에 `EXPECTED_PATH_ARGUMENT`  |
| `${count}` 컴파일                                                                  | 이름 범위에 `MISSING_CALL_OPENING_PAREN` |
| `${GET('event', 'severity')}` 컴파일                                               | 이름 범위에 `UNKNOWN_FUNCTION`           |
