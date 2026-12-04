# 0024 목록 연산 인자 검사의 순서와 시점

이 ADR은 [ADR 0023](0023-list-operations.md)의 문법 결정을 보완한다. ADR 0023의 결정과 확인 사례는 그대로 적용한다.

- ADR 0023은 첫 인자가 경로가 아닐 때의 `EXPECTED_PATH_ARGUMENT`와 인자 수가 다를 때의 `INVALID_ARGUMENT_COUNT`를 따로 정했다. 이 ADR은 두 조건이 함께 해당할 때 보고할 오류를 정한다.
- 목록 연산의 두 검사를 파서가 수행한다고 정한다. 컴파일 오류가 여러 개인 템플릿에서 어느 오류를 먼저 보고하는지가 이 시점에 따라 정해진다.

## 배경

등록 함수의 인자 수는 파싱이 끝난 뒤 검사기가 확인한다. 파서는 등록되지 않은 함수 이름을 만나면 그 자리에서 `UNKNOWN_FUNCTION`을 보고한다. `EXIST`는 전용 구문이고, 파서가 호출의 닫는 괄호에서 인자가 경로 하나인지 확인한다. [내장 함수 호출 ADR](0010-builtin-function-calls.md) · [경로 연산자 ADR](0016-context-path-operator.md)

## 결정

### 오류 순서

- 첫 인자가 있으면 그 인자가 괄호로 감싸지 않은 경로인지 먼저 확인한다. 경로가 아니면 인자 수와 관계없이 첫 인자 범위에 `EXPECTED_PATH_ARGUMENT`를 보고한다. `JOIN('x')`와 `CONTAINS('x', 1, 2)`는 `'x'`의 범위에 `EXPECTED_PATH_ARGUMENT`다.
- 첫 인자가 경로이고 인자 수가 다르면 호출 전체 범위에 `INVALID_ARGUMENT_COUNT`를 보고한다. 인자가 하나도 없는 `COUNT()`도 `INVALID_ARGUMENT_COUNT`다.

### 검사 시점

- 파서가 목록 연산 호출의 닫는 괄호에서 위 두 검사를 수행한다. 검사를 통과한 호출만 `list` 노드가 된다.
- 그래서 목록 연산의 인자 오류는 같은 표현식에서 파서가 그 뒤에 발견할 오류보다 먼저 보고된다. `${COUNT() + UNKNOWN()}`은 `COUNT()`의 `INVALID_ARGUMENT_COUNT`다. 등록 함수는 검사기가 인자 수를 확인하므로 `${NUM() + UNKNOWN()}`은 `UNKNOWN`의 `UNKNOWN_FUNCTION`이다.
- 템플릿에서 표현식의 경계를 찾다가 나는 오류는 파싱보다 먼저다. `${COUNT() + 'unclosed}`는 `UNTERMINATED_TEMPLATE_EXPRESSION`이다.

## 근거와 결과

첫 인자가 경로가 아니면 인자 수를 맞춰도 템플릿은 동작하지 않는다. 경로 오류를 먼저 보고하면 사용자는 고쳐야 할 첫 인자와 올바른 사용 예를 바로 본다. 인자 수 오류를 먼저 보고하면 `JOIN('x')`를 `JOIN('x', ',')`로 고친 뒤에 다시 경로 오류를 만난다.

파서가 검사하면 `list` 노드는 항상 경로를 갖고, `args`의 길이는 이름마다 정해진다. AST 타입이 이 형태를 표현하므로 검사기, 평가기, AST 스냅샷 복사는 인자 수를 다시 확인하지 않는다. 검사기로 미루려면 경로가 없거나 인자 수가 틀린 `list` 노드를 파서가 만들 수 있어야 하고, 이 노드를 다루는 모든 단계가 그 경우를 처리해야 한다. `EXIST`도 같은 이유로 파서가 검사한다.

이 때문에 목록 연산과 등록 함수는 여러 오류가 섞인 표현식에서 먼저 보고하는 오류가 다르다. 한 번에 하나의 오류만 보고하므로 어느 경우에도 첫 오류를 고치면 다음 오류가 보고된다.

## 확인 사례

| 표현식 또는 동작                   | 기대 결과                                 |
| ---------------------------------- | ----------------------------------------- |
| `JOIN('x')`, `CONTAINS('x', 1, 2)` | 첫 인자 범위에 `EXPECTED_PATH_ARGUMENT`   |
| `COUNT()`, `JOIN(event::ips)`      | 호출 전체 범위에 `INVALID_ARGUMENT_COUNT` |
| `${COUNT() + UNKNOWN()}`           | `COUNT()` 범위에 `INVALID_ARGUMENT_COUNT` |
| `${NUM() + UNKNOWN()}`             | `UNKNOWN` 범위에 `UNKNOWN_FUNCTION`       |
| `${COUNT() + 'unclosed}`           | `UNTERMINATED_TEMPLATE_EXPRESSION`        |
