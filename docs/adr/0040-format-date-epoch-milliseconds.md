# 0040 `FORMAT_DATE`의 에포크 밀리초 입력

이 ADR은 `FORMAT_DATE`의 첫 번째 인자에 대한 다음 결정을 대체한다. 두 ADR의 나머지 결정은 그대로 적용한다.

- [ADR 0011](0011-excel-format-compatibility.md#날짜-처리)의 첫 번째 인자를 "`Z` 또는 UTC 오프셋이 포함된 ISO 8601 날짜·시간 문자열"로 한정한 범위, "`FORMAT_DATE`에 Excel 일련번호를 넘기면 첫 번째 인자에서 타입 오류가 발생한다"와 확인 사례 `FORMAT_DATE(42670, 'yyyy-MM-dd', 'UTC')`
- [ADR 0022](0022-num-date-conversion.md#format_date)의 "첫 번째 인자는 계속 ISO 날짜·시간 문자열만 받는다"와 "`DATE`의 결과를 다시 `FORMAT_DATE`에 넘길 수 없다", 확인 사례 `FORMAT_DATE(DATE('2026-11-27T05:30:00Z'), 'yyyy-MM-dd', 'UTC')`

## 배경

`DATE`는 UTC 에포크 밀리초 `number`를 반환하고 `FORMAT_DATE`는 ISO 날짜·시간 문자열만 받으므로, 발생 시각에 24시간을 더한 처리 기한처럼 계산한 시각을 표시할 수 없다. ADR 0022는 숫자를 받는 확장을 계산한 시각을 표시할 필요가 생길 때 정하도록 남겼다. [alpha.10 로드맵](../roadmap/0.2.0-alpha/alpha.10.md)

값의 종류에는 `number`와 `bigint`가 있다. 컨텍스트에서 조회한 `bigint`는 크기와 상관없이 `bigint`로 남고, 양쪽이 정수이고 한쪽 이상이 `bigint`인 덧셈, 뺄셈, 곱셈과 나누어떨어지는 나눗셈의 결과도 `bigint`다. [컨텍스트 값 조회의 `bigint` 반환 ADR](0015-context-bigint-values.md) · [숫자 정밀도 ADR](0009-numeric-precision.md)

## 결정

### 첫 번째 인자

- ISO 날짜·시간 문자열 또는 UTC 에포크 밀리초인 `number`·`bigint`를 받는다. 문자열의 입력 형식과 결과는 바뀌지 않는다.
- 숫자는 항상 에포크 밀리초다. Excel 일련번호나 에포크 초로 해석하지 않는다.
- 절댓값이 `8640000000000000` 이하인 값을 받는다. 밖이면 첫 번째 인자 범위에 `INVALID_DATE_VALUE`를 보고한다.
- `bigint`는 범위를 검사한 뒤 `number`로 바꾼다.
- 소수 밀리초는 0 방향으로 버린다.
- `null`과 불리언은 첫 번째 인자 범위에 `INVALID_ARGUMENT_TYPE`을 보고한다.

`DATE`는 숫자를 받지 않는다. `FORMAT_DATE`의 인자 수는 세 개이며 `timeZone`은 필수다. 에포크 밀리초 전용 함수는 두지 않는다.

### 오류

- `ZslInvalidArgumentTypeError`의 `expectedType` 공개 타입에 `'string | number'`를 더한다. `FORMAT_DATE`의 첫 번째 인자가 이 값을 쓰며 메시지는 "문자열 또는 숫자 타입이어야 합니다"로 안내한다. `pattern`과 `timeZone`의 `expectedType`은 `'string'`이다.
- `INVALID_DATE_VALUE`의 메시지는 `FORMAT_DATE`와 `DATE`가 함께 쓰며 "날짜·시간 값이 올바르지 않습니다. 문자열은 Z 또는 UTC 오프셋이 포함된 ISO 날짜·시간이어야 하고, 숫자는 표현할 수 있는 범위 안이어야 합니다."다.

## 근거와 결과

에포크 밀리초는 `DATE`의 반환값과 단위가 같아 새 값 종류 없이 계산 결과를 바로 표시한다. 범위는 JavaScript `Date`가 표현하는 범위다. 범위 안의 정수는 모두 안전 정수이므로 `bigint`를 `number`로 바꿔도 값이 달라지지 않는다.

`DATE`의 결과는 `number`라서 값의 출처를 구별할 수 없다. 따라서 에포크 초나 Excel 일련번호를 담은 값은 오류 없이 1970년 전후의 날짜가 된다. 데이터 필드가 ISO 문자열에서 이런 숫자로 바뀌어도 이미 작성한 템플릿은 타입 오류를 내지 않는다. 필드의 형식은 데이터를 제공하는 쪽의 계약으로 두고 이 위험을 받아들인다. 초 단위 값은 `* 1000`을 해서 넘긴다. 전용 함수를 두면 기존 타입 검사가 남지만 같은 일을 하는 함수가 둘이 된다.

`timeZone`을 생략할 수 있게 하고 기본값을 UTC로 두면 다른 시간대의 사용자에게 어긋난 시각이 오류 없이 나가므로 필수로 둔다.

`expectedType` union이 넓어지므로 이 타입의 값을 전부 나열한 사용 코드는 타입 검사에 실패할 수 있다. 릴리스 설명에 공개 타입 변경으로 적는다.

두 시각의 차이는 시각이 아니므로 `FORMAT_DATE`로 표시하지 않는다. 예를 들어 25시간 차이를 UTC로 표시하면 `1970-01-02 01:00`이 된다.

## 확인 사례

`FMT`는 `'yyyy-MM-dd HH:mm:ss.SSS', 'UTC'`를 뜻한다.

| 표현식 또는 동작                                                      | 기대 결과                                                                  |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `FORMAT_DATE(1735542000000, FMT)`                                     | `2024-12-30 07:00:00.000`                                                  |
| `FORMAT_DATE(DATE('2024-12-30T07:00:00Z') + 86400000, FMT)`           | `2024-12-31 07:00:00.000`                                                  |
| `FORMAT_DATE(42670, FMT)`                                             | `1970-01-01 00:00:42.670`                                                  |
| `FORMAT_DATE(-1.5, FMT)`                                              | `1969-12-31 23:59:59.999`                                                  |
| `FORMAT_DATE(8640000000000000, 'yyyy-MM-dd', 'UTC')`                  | `275760-09-13`                                                             |
| `FORMAT_DATE(-8640000000000000, 'yyyy-MM-dd', 'UTC')`                 | `-271821-04-20`                                                            |
| `FORMAT_DATE(8640000000000001, FMT)`                                  | 첫 번째 인자의 `INVALID_DATE_VALUE`                                        |
| `FORMAT_DATE(-8640000000000001, FMT)`                                 | 첫 번째 인자의 `INVALID_DATE_VALUE`                                        |
| `FORMAT_DATE(9007199254740993, FMT)`                                  | 첫 번째 인자의 `INVALID_DATE_VALUE`                                        |
| `{ event: { at: 1735542000000n } }`에서 `FORMAT_DATE(event::at, FMT)` | `2024-12-30 07:00:00.000`                                                  |
| `FORMAT_DATE(null, FMT)`, `FORMAT_DATE(false, FMT)`                   | 첫 번째 인자의 `INVALID_ARGUMENT_TYPE`, `expectedType: 'string \| number'` |
| `DATE(1795757400000)`                                                 | 첫 번째 인자의 `INVALID_ARGUMENT_TYPE`                                     |
