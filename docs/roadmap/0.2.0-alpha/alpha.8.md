# 0.2.0-alpha.8 함수 시그니처

함수 호출의 괄호 안에서 함수의 인자 목록과 커서가 있는 인자를 보여 준다.

| 구성      | 예시                          | 적용 규칙                                                         |
| --------- | ----------------------------- | ----------------------------------------------------------------- |
| 시그니처  | `FORMAT_NUM(number, pattern)` | 이름, 인자 이름, 설명을 담는다.                                   |
| 현재 인자 | `${FORMAT_NUM(event::count, ` | 커서를 감싼 호출의 깊이에서 커서 앞 쉼표 수로 몇 번째인지 정한다. |

```ts
zsl.signatureHelp('${FORMAT_NUM(event::count, ', 27)
// { signature: { name: 'FORMAT_NUM', description: '…', parameters: [{ name: 'number', … }, { name: 'pattern', … }] }, activeParameter: 1 }

zsl.signatureHelp('${NUM(1)', 8)
// undefined
```

[함수 문서](../../functions.md)에 정의된 인자 이름과 설명을 공개 시그니처 표 `zslFunctionSignatures`에 담는다.

이 버전에서 정한 것:

- **엔진 API** — `ZSL#signatureHelp(source, offset)` 는 `{ signature, activeParameter }` 또는 `undefined` 를 돌려준다. 시그니처는 `{ name, description, parameters: [{ name, description }] }` 하나다. 검증과 입력 한도는 `complete()` 와 같고, 한도를 넘으면 `undefined` 다. [ADR 0038](../../adr/0038-function-signature-help.md#엔진-api)
- **함수 표 공개** — 인자 이름과 설명을 더한 표를 `zslFunctionSignatures` 로 내보낸다. 호출 가능한 이름 순서이고 얼려 있다. 인자 이름은 함수 문서 `호출 형식` 의 이름이다. [ADR 0038](../../adr/0038-function-signature-help.md#함수-표와-공개)
- **감싼 호출** — 커서 앞 토큰을 뒤로 훑어 짝 없는 `(` 를 찾는다. 이름 뒤의 `(` 가 호출 괄호다. 묶음 괄호와 경로 계산 구간 괄호는 건너뛰고 바깥 호출을 찾는다. 이름을 모르는 호출 괄호(소문자 이름, `::` 뒤 이름, `한NUM` 처럼 맞닿은 이름 전체가 호출 이름이 아닌 것)에서는 멈추고 `undefined` 다. `${` 나 `}` 에 먼저 닿으면 `undefined` 다. [ADR 0038](../../adr/0038-function-signature-help.md#감싼-호출)
- **현재 인자** — 그 호출 깊이의 쉼표 수다. 인자 수보다 많아도 그대로 돌려준다. [ADR 0038](../../adr/0038-function-signature-help.md#현재-인자)
- **monaco** — `registerZslLanguage` 가 시그니처 제공자를 등록한다. 트리거 문자는 `(`, `,`, 다시 판정 문자는 `)` 다. 마우스 클릭으로는 열지 않고 Ctrl/Cmd+Shift+Space 로 연다. `ZslMonaco` 에 `registerSignatureHelpProvider` 가 필요하다. [ADR 0038](../../adr/0038-function-signature-help.md#monaco-시그니처-제공자)

## 구현 범위

설계 결정은 [ADR 0038](../../adr/0038-function-signature-help.md) 을 따른다.

- [호출 가능한 이름 모듈](../../../src/callable-names.ts)의 표에 인자 이름과 설명을 더한다. 이름마다 한 행이 있어야 컴파일되고, 인자 수가 등록 함수의 `argumentCount` 와 전용 구문의 파서 인자 수와 같게 한다.
- 커서를 감싼 호출 찾기를 [커서 위치 판정 모듈](../../../src/completion/path-position.ts)에 더한다. alpha.1 의 토큰 목록에서 괄호 깊이와 쉼표로 판단하고, 짝 없는 `?` 찾기와 역방향 괄호 스캔을 함께 쓴다.
- `ZSL#signatureHelp` 를 더하고 [패키지 진입점](../../../src/zsl/index.ts)에서 `zslFunctionSignatures` 와 새 타입을 내보낸다.
- monaco 시그니처 제공자를 만들고 `registerZslLanguage` 가 등록하게 한다. `ZslMonaco` 를 쓰는 기존 테스트 모의 객체에 새 멤버를 더한다.
- 플레이그라운드는 시그니처 위젯 기능 `parameterHints` 를 가져온다. [ADR 0033](../../adr/0033-playground-monaco-integration.md#진입점과-의존성)
- [공개 API](../../api.md), [API 레퍼런스](../../api-reference/index.md), [Monaco Editor 연동](../../api-reference/monaco.md), 문서 목록에 계약을 쓴다.
- 패키지 버전을 `0.2.0-alpha.8` 로 올린다.

## 범위 밖

- 마우스로 인자 안을 클릭할 때 위젯 열기.
- 함수 완성 후보의 설명 표시.
- 커서가 있는 식까지만 토큰으로 나누는 최적화.

## 확인 기준

### 자동 확인

`|` 는 커서다.

| 입력 또는 동작                                                       | 기대 결과                                                                                             |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `${FORMAT_NUM(event::count, \|` 에서 시그니처                        | `FORMAT_NUM` 의 둘째 인자                                                                             |
| `${JOIN(event::tags, \|` 에서 시그니처                               | `JOIN` 의 둘째 인자(구분자)                                                                           |
| `${FORMAT_NUM(NUM(\|` 에서 시그니처                                  | 안쪽 호출 `NUM` 의 첫째 인자                                                                          |
| `${FORMAT_NUM((1 + \|`, `${EXIST(event::(keys::\|`                   | 바깥 호출의 첫째 인자                                                                                 |
| `${NUM(1, \|`                                                        | `NUM`, `activeParameter` `1`                                                                          |
| `${num(\|`, `${event::NUM(\|`, `${FORMAT_NUM(한NUM(\|`, `${NUM(1)\|` | `undefined`                                                                                           |
| `zslFunctionSignatures`                                              | 8개 시그니처, 얼어 있다.                                                                              |
| `registerZslLanguage` 만 한 모델의 `${FORMAT_NUM(1, \|`              | 시그니처 `FORMAT_NUM(number, pattern)`, 둘째 인자 강조                                                |
| 검사 명령                                                            | `typecheck`, `lint`, `format:check`, Vitest, `build`, `npm pack --dry-run`, 웹사이트 빌드가 통과한다. |

### 사람 확인

| 입력 또는 동작                                                   | 기대 결과                                      |
| ---------------------------------------------------------------- | ---------------------------------------------- |
| 플레이그라운드에서 `${FORMAT_NUM(` 입력 후 `event::count, ` 입력 | 위젯이 열리고 강조가 `pattern` 으로 옮겨 간다. |
| 플레이그라운드에서 호출 안에 커서를 두고 Ctrl/Cmd+Shift+Space    | 위젯이 열린다.                                 |
| 플레이그라운드에서 `)` 로 호출을 닫음                            | 위젯이 닫히거나 바깥 호출로 바뀐다.            |
