# 0017 `GET`·`EXIST` 전용 오류 클래스 제거

이 ADR은 [ADR 0004](0004-get-result-values.md)의 `INVALID_FUNCTION_RESULT` 보고와 [ADR 0010](0010-builtin-function-calls.md)의 "검사기는 호출의 최소 인자 수를 확인한다"를 대체한다. 컨텍스트 조회는 [ADR 0016](0016-context-path-operator.md)의 경로 연산자를 따른다.

## 배경

`ZslInsufficientArgumentsError`(`INSUFFICIENT_ARGUMENTS`)는 최소 인자 수를 정한 함수에서만 발생했고, 그런 함수는 `GET`과 `EXIST`뿐이었다. `ZslInvalidFunctionResultError`(`INVALID_FUNCTION_RESULT`)는 `GET`에서만 발생했다. 두 함수를 제거하면 두 오류는 발생하지 않는다.

## 결정

- `ZslInsufficientArgumentsError`와 `ZslInvalidFunctionResultError`를 패키지 진입점과 오류 규격에서 제거한다. [오류 클래스와 코드](../api-reference/error-codes.md)
- 내장 함수는 고정 인자 수만 정한다. 검사기는 인자 수가 다르면 `INVALID_ARGUMENT_COUNT`를 보고한다.

## 근거와 결과

`GET`과 `EXIST` 제거로 이미 기존 표현식과 호환되지 않는 버전이다. 발생할 수 없는 코드를 공개 표면과 문서에 남기면 소비처가 처리할 필요 없는 분기를 유지하게 된다. 두 클래스를 가져오던 코드는 컴파일 오류가 되며, 경로 조회의 오류는 `INVALID_PATH_RESULT`와 `INVALID_PATH_KEY_TYPE`으로 처리한다.
