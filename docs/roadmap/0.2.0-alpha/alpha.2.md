# 0.2.0-alpha.2 진단 목록

에디터가 오류 위치에 밑줄을 그릴 수 있도록 컴파일·검사 오류를 예외 대신 진단 배열로 돌려준다.

| 구성      | 예시                 | 적용 규칙                                                                                     |
| --------- | -------------------- | --------------------------------------------------------------------------------------------- |
| 진단      | `${1 +}`             | `{ code, message, span }` 을 담는다. 구간 오류의 `code` 와 `span` 은 `compile()` 오류와 같다. |
| 오류 없음 | `${1 + 2}`           | 빈 배열이다.                                                                                  |
| 여러 구간 | `${a} ${1 +} ${2 *}` | `${ }` 구간마다 첫 오류 하나를 원문 순서로 낸다. 진단 3개다.                                  |

`compile()` 은 첫 오류 하나만 보고한다. `${a} ${1 +} ${2 *}` 는 `${a}` 의 `MISSING_CALL_OPENING_PAREN` 만 나온다.

이 버전에서 정한 것:

- **공개 API 이름과 형태** — `ZSL` 인스턴스 메서드 `diagnose(source): readonly ZslDiagnostic[]` 로 두고 생성자에서 바인딩한다. `ZslDiagnostic` 은 `{ code, message, span }` 이며 `code` 의 타입은 `string` 이다. 문서에서 `ZslDiagnostic` 을 "진단", `ZslIssue` 를 "오류 세부 항목" 으로 부른다.
- **진단 개수** — `${ }` 구간마다 첫 오류 하나를 보고한다. 템플릿은 구간마다 따로 파싱하므로 오류를 견디는 파서가 필요하지 않다. 한 구간 안의 두 번째 오류는 보고하지 않는다.
- **입력 길이 한도** — 한도를 넘는 원문은 파싱하지 않고 `INPUT_LENGTH_LIMIT_EXCEEDED` 진단 하나를 `[maxInputLength, source.length)` 범위로 돌려준다. 문자열이 아닌 원문에는 `ZslInvalidSourceTypeError` 를 던진다. `tokenize()` 는 지금처럼 예외를 던진다.

## 구현 범위

진단 API 의 계약은 [ADR 0028](../../adr/0028-diagnostics-api-contract.md), 컴파일과 진단의 구간 처리 공유는 [ADR 0029](../../adr/0029-shared-segment-results-for-compile-and-diagnostics.md), 진단과 컴파일 오류가 같아야 하는 범위와 진단의 입력은 [ADR 0030](../../adr/0030-diagnostics-scope-and-inputs.md) 의 결정을 따른다.

- 템플릿 모듈에 구간 결과(텍스트 조각, 표현식 조각, ZSL 오류)를 하나씩 내는 지연 생성기를 둔다. `compileTemplate()` 은 첫 오류에서 멈추고 그 오류 객체를 던지며, `diagnose()` 는 끝까지 읽는다. `ZslSyntaxError` · `ZslValidationError` 만 결과로 내고 그 밖의 예외는 그대로 던진다. [템플릿](../../../src/template/template.ts)
- 한 구간 안의 오류 순서는 `compile()` 과 같다. 등록 함수의 인자 수는 구간 전체를 파싱한 뒤 검사하므로 `${NUM() + UNKNOWN()}` 은 `UNKNOWN_FUNCTION` 이고, 목록 연산의 인자 수는 파서가 닫는 괄호에서 검사하므로 `${COUNT() + UNKNOWN()}` 은 `INVALID_ARGUMENT_COUNT` 다. [compile()](../../api-reference/compile.md)
- 진단 항목은 오류의 `code` 와 `issues` 항목의 `message` · `span` 을 담는다. `ZslIssue` 의 `kind` 는 담지 않는다. [진단 타입](../../../src/exception/types.ts)
- `diagnose()` 는 비문자열 검사만 `compile()` 과 공유하고, 한도 초과는 진단으로 바꾼다. [ZSL](../../../src/zsl/zsl.ts)
- 패키지 진입점에서 `ZslDiagnostic` 타입을 내보낸다. [패키지 진입점](../../../src/zsl/index.ts)
- 공개 API 문서에 진단 API 절을 추가하고 API 참조에 새 페이지를 만든다. `ZslIssue` 를 "진단" 이라 부르던 문장을 고친다. 새 페이지는 API 참조 목차, 웹사이트 사이드바, `llms.txt` 에도 추가한다. [공개 API](../../api.md) · [API 참조 목차](../../api-reference/index.md) · [사이드바](../../../website/sidebars.ts) · [llms.txt](../../../llms.txt)

## 확인 기준

입력은 JavaScript 문자열 리터럴로 적는다.

새 진단 테스트 파일에 아래 `diagnose()` 사례를 `it.each` 표 하나로 두고, 문자열이 아닌 원문 사례를 하나 더한다. `compile()` 사례는 기존 오류 테스트에 둔다. 기존 테스트는 `ZSL` 타입 어댑터에 `diagnose` 를 더하는 것 외에는 수정 없이 통과해야 한다. [테스트 사례 배치](../../adr/0001-test-case-placement.md)

| 입력 또는 동작                                                               | 기대 결과                                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `'${1 +}'`                                                                   | `MISSING_OPERAND`, 범위 `[5, 5)`                                                                  |
| `'${1 + 2}'`                                                                 | 빈 배열                                                                                           |
| `'${a} ${1 +} ${2 *}'`                                                       | `MISSING_CALL_OPENING_PAREN` `[2, 3)`, `MISSING_OPERAND` `[10, 10)`, `MISSING_OPERAND` `[17, 17)` |
| `'결과: ${4 + 6'`                                                            | `UNTERMINATED_TEMPLATE_EXPRESSION` `[4, 11)`, 예외를 던지지 않는다.                               |
| `'${NUM()}'`                                                                 | `INVALID_ARGUMENT_COUNT` `[2, 7)`                                                                 |
| `'${1 +} 결과 ${4 + 6'`                                                      | `MISSING_OPERAND` `[5, 5)`, `UNTERMINATED_TEMPLATE_EXPRESSION` `[10, 17)`                         |
| `'${NUM() + UNKNOWN()} ${a}'`                                                | `UNKNOWN_FUNCTION` `[10, 17)`, `MISSING_CALL_OPENING_PAREN` `[23, 24)`                            |
| `const { diagnose } = new ZSL({ maxInputLength: 3 })` 후 `diagnose('😀${1')` | `INPUT_LENGTH_LIMIT_EXCEEDED` `[3, 5)` 하나                                                       |
| 문자열이 아닌 원문                                                           | `ZslInvalidSourceTypeError` 를 던진다.                                                            |
| `'${a} ${1 +} ${2 *}'` 컴파일                                                | 지금처럼 `MISSING_CALL_OPENING_PAREN` `[2, 3)` 하나를 던진다.                                     |
