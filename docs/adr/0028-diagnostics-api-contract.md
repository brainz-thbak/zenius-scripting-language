# 0028 진단 API 계약

## 배경

에디터는 오류 위치에 밑줄을 그리려고 컴파일 오류를 배열로 받아야 한다. `compile()` 은 첫 오류 하나를 예외로 던진다. 템플릿은 `${ }` 구간마다 따로 파싱하므로, 구간마다 오류를 잡고 다음 구간으로 넘어가면 오류를 견디는 파서 없이도 여러 오류를 보고할 수 있다. [템플릿](../../src/template/template.ts) · [alpha.2 로드맵](../roadmap/0.2.0-alpha/alpha.2.md)

공개 문서는 오류의 `issues` 항목인 `ZslIssue` 를 이미 "진단" 이라 부른다. alpha.1 은 이후의 진단·완성 API 도 `ZSL` 인스턴스 메서드로 두기로 정했다. [공개 API](../api.md#오류와-진단) · [alpha.1 로드맵](../roadmap/0.2.0-alpha/alpha.1.md)

## 결정

### API 모양

- `ZSL` 인스턴스 메서드 `diagnose(source): readonly ZslDiagnostic[]` 로 둔다. `compile()` · `tokenize()` 와 같이 생성자에서 바인딩한다.
- `ZslDiagnostic` 은 `{ code, message, span }` 이다. `code` 와 `message` 는 오류의 `code` 와 `issues` 항목의 `message` 이고, `span` 은 템플릿 원문 기준 UTF-16 오프셋이다.
- `code` 의 타입은 `string` 이다. 코드 목록의 기준은 [오류 코드 문서](../api-reference/error-codes.md)다.
- `ZslIssue` 의 `kind` 는 담지 않는다. 원인은 `code` 로 판별한다. [ADR 0003](0003-error-classification-by-code.md)
- 문서에서 `ZslDiagnostic` 을 "진단", `ZslIssue` 를 "오류 세부 항목" 으로 부른다.

### 보고 범위

- `${ }` 구간마다 첫 오류 하나를 원문 순서로 보고한다. 오류가 없으면 빈 배열이다.
- 컴파일·검사 단계의 오류만 보고한다. `evaluate()` 에서 나는 오류는 다루지 않는다.
- 원문이 입력 길이 한도를 넘으면 파싱하지 않고 진단 하나를 돌려준다. `code` 는 `INPUT_LENGTH_LIMIT_EXCEEDED`, `message` 는 `ZslInputLengthLimitExceededError` 의 메시지, `span` 은 `[maxInputLength, source.length)` 다.
- 원문이 문자열이 아니면 `ZslInvalidSourceTypeError` 를 던진다.
- `tokenize()` 는 한도를 넘는 원문에 지금처럼 예외를 던진다.

## 근거와 결과

구간별 첫 오류를 모두 보고하면 사용자는 오류를 하나 고칠 때마다 다음 오류를 새로 만나지 않는다. 비용은 구간마다 오류를 잡는 것뿐이다. 한 구간 안의 두 번째 오류는 보이지 않으며, 이를 보려면 오류를 견디는 파서가 필요하다.

`code` 를 유니언으로 두려면 파서와 검사기가 던질 수 있는 오류 클래스를 손으로 나열해야 하고, 오류가 늘 때 누락을 잡는 검사가 없다. `string` 은 `ZslError.code` 와 같은 계약이다. 반환 타입이므로 나중에 유니언으로 좁혀도 읽는 쪽은 깨지지 않는다.

한도 초과는 사용자가 입력한 원문의 상태이므로 진단 배열로 보여 줄 수 있다. 예외로 두면 에디터 연결마다 같은 변환을 다시 짠다. 넘친 범위를 엔진이 정하므로 에디터는 그 구간에 밑줄을 그린다. 비문자열은 호출부의 버그라 예외로 남긴다. `tokenize()` 는 원문 전체의 상태를 담을 자리가 없어 예외를 유지한다.

`ZSL` 타입에 필수 메서드가 하나 더 생기므로 `ZSL` 을 구조적으로 구현하던 어댑터는 `diagnose` 를 갖추거나 `Pick<ZSL, 'compile'>` 처럼 필요한 메서드만 고른 타입을 쓴다.

## 확인 사례

| 입력 또는 동작 (JavaScript 문자열 표기)                                      | 기대 결과                                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `'${1 +}'`                                                                   | `MISSING_OPERAND` `[5, 5)`                                                                        |
| `'${1 + 2}'`                                                                 | 빈 배열                                                                                           |
| `'${a} ${1 +} ${2 *}'`                                                       | `MISSING_CALL_OPENING_PAREN` `[2, 3)`, `MISSING_OPERAND` `[10, 10)`, `MISSING_OPERAND` `[17, 17)` |
| `'결과: ${4 + 6'`                                                            | `UNTERMINATED_TEMPLATE_EXPRESSION` `[4, 11)`, 예외를 던지지 않는다.                               |
| `'${NUM()}'`                                                                 | `INVALID_ARGUMENT_COUNT` `[2, 7)`                                                                 |
| `'${1 +} 결과 ${4 + 6'`                                                      | `MISSING_OPERAND` `[5, 5)`, `UNTERMINATED_TEMPLATE_EXPRESSION` `[10, 17)`                         |
| `const { diagnose } = new ZSL({ maxInputLength: 3 })` 후 `diagnose('😀${1')` | `INPUT_LENGTH_LIMIT_EXCEEDED` `[3, 5)` 하나                                                       |
| 문자열이 아닌 원문                                                           | `ZslInvalidSourceTypeError` 를 던진다.                                                            |

## 관련 로드맵

- [alpha.2 진단 목록](../roadmap/0.2.0-alpha/alpha.2.md)
- [alpha.5 오류 밑줄](../roadmap/0.2.0-alpha/alpha.5.md)
