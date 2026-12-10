# 0038 함수 시그니처 도움말

## 배경

alpha.8 은 함수 호출의 괄호 안에서 그 함수의 인자 목록과 커서가 있는 인자를 보여 준다. [alpha.8 로드맵](../roadmap/0.2.0-alpha/alpha.8.md)

이미 정한 것은 다음과 같다.

- 시그니처 도움말은 `complete()` 와 다른 `ZSL` 메서드로 두고 내부 커서 위치 판정을 함께 쓴다. [ADR 0036](0036-schema-path-completion.md#엔진-api) · [ADR 0037](0037-function-name-completion.md#배경)
- 등록 함수(`FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE`)와 전용 구문(`EXIST`, `COUNT`, `JOIN`, `CONTAINS`) 이름은 [호출 가능한 이름 모듈](../../src/callable-names.ts) 하나에서 읽는다. [ADR 0037](0037-function-name-completion.md#이름-표)
- `ZslMonaco` 는 `registerZslLanguage` 가 부르는 `languages` 멤버만 `Pick` 한 타입이다. [ADR 0031](0031-monaco-entry-and-language-registration.md)
- 플레이그라운드는 버전마다 필요한 monaco 기능 import 를 더한다. alpha.8 은 `parameterHints` 다. [ADR 0033](0033-playground-monaco-integration.md#진입점과-의존성)

공개 토큰과 문법에서 확인한 사실은 다음과 같다.

- 렉서는 공백 토큰을 내지 않는다. 함수 이름과 `(` 사이에는 공백을 둘 수 있다(`FORMAT_NUM (1, 2)`).
- 문자열 안의 `(`·`)`·`,`·`}` 는 `string` 토큰 안에 있다. 닫히지 않은 문자열도 하나의 `string` 토큰이다.
- 묶음 괄호 `(` 는 `${`, `(`, `,`, 연산자, `?`, `:` 뒤에 오고, 경로 계산 구간 `(` 는 `::` 뒤에 온다. 호출 괄호만 이름 바로 뒤에 온다.
- 렉서는 `한NUM` 을 오류 식별자 `한` 과 식별자 `NUM` 두 토큰으로 나눈다. 맞닿은 이름 토큰을 한 이름으로 읽어야 이름 경계가 맞다. 완성은 이미 그렇게 읽는다.
- 함수 이름은 대소문자를 구분한다(`num(1)` 은 `UNKNOWN_FUNCTION`).
- 인자 수는 등록 함수는 `builtinFunctions` 의 `argumentCount`, 전용 구문은 파서가 정한다(`EXIST`·`COUNT` 1, `JOIN`·`CONTAINS` 2). 인자 이름과 설명은 [함수 문서](../functions.md)에만 있다.
- monaco 시그니처 위젯은 `(`·`,` 같은 트리거 문자와 수동 명령(`editor.action.triggerParameterHints`, Ctrl/Cmd+Shift+Space)으로 열린다. 열린 동안 키보드 커서 이동과 편집으로 다시 요청하고, 마우스로 커서를 옮기면 닫힌다. `activeParameter` 가 인자 목록 밖이면 아무 인자도 강조하지 않는다.

## 결정

### 엔진 API

```ts
export interface ZslFunctionParameter {
  readonly name: string
  readonly description: string
}

export interface ZslFunctionSignature {
  readonly name: string
  readonly description: string
  readonly parameters: readonly ZslFunctionParameter[]
}

export interface ZslSignatureHelp {
  readonly signature: ZslFunctionSignature
  readonly activeParameter: number
}

signatureHelp(source: string, offset: number): ZslSignatureHelp | undefined
```

- `ZSL` 인스턴스 메서드다. 생성자에서 바인딩한다. 본체 선언에 monaco 타입이 없다.
- 커서를 감싼 호출이 없으면 `undefined` 다. 편집 중 문법 오류는 `undefined` 의 이유가 아니다.
- `source` 가 문자열이 아니면 `ZslInvalidSourceTypeError`, `offset` 이 `0` 이상 `source.length` 이하의 정수가 아니면 `RangeError` 를 던진다. `complete()` 와 같다.
- `source.length` 가 `maxInputLength` 를 넘으면 원문을 읽지 않고 `undefined` 를 돌려준다.
- 원문 전체를 `complete()` 와 같은 공개 토큰 목록으로 나눈다. 커서가 있는 식까지만 나누는 경로를 따로 두지 않는다.

### 함수 표와 공개

```ts
export const zslFunctionSignatures: readonly ZslFunctionSignature[];
```

- 호출 가능한 이름 모듈의 표가 이름마다 인자 이름과 설명을 갖는다. `@rnd2/zsl` 의 ESM·CommonJS 진입점이 이 표를 `zslFunctionSignatures` 로 내보낸다.
- 순서는 호출 가능한 이름 순서다: `FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE`, `EXIST`, `COUNT`, `JOIN`, `CONTAINS`.
- 표와 그 안의 객체·배열은 모두 얼린다. `signatureHelp()` 는 표에 있는 같은 시그니처 객체를 돌려준다.
- 인자 이름은 함수 문서 `## 호출 형식` 의 이름이다. 인자 설명은 그 문서 인자 표의 설명 칸, 함수 설명은 문서 첫 문장이다. 설명은 마크다운 없는 한국어 평문이다.
- 호출 가능한 이름마다 표에 한 행이 있어야 컴파일된다. 표의 인자 수는 등록 함수의 `argumentCount`, 전용 구문의 파서 인자 수와 같아야 한다.

| 이름          | 인자                           |
| ------------- | ------------------------------ |
| `FORMAT_NUM`  | `number`, `pattern`            |
| `FORMAT_DATE` | `value`, `pattern`, `timeZone` |
| `NUM`         | `value`                        |
| `DATE`        | `value`                        |
| `EXIST`       | `path`                         |
| `COUNT`       | `path`                         |
| `JOIN`        | `path`, `separator`            |
| `CONTAINS`    | `path`, `value`                |

### 감싼 호출

커서를 감싼 호출은 커서 앞에서 끝나는 토큰을 뒤로 훑어 찾는다. [커서 위치 판정 모듈](../../src/completion/path-position.ts)이 맡고, 짝 없는 `?` 를 찾는 역방향 괄호 깊이 스캔을 함께 쓴다.

1. 끝이 `offset` 이하인 토큰만 본다. 커서에 걸친 토큰(문자열 안의 커서 등)은 괄호나 쉼표가 아니다.
2. `)` 를 만나면 깊이를 하나 올리고, 짝이 되는 `(` 에서 내린다. 닫힌 호출과 닫힌 묶음 괄호는 이렇게 건너뛴다.
3. 깊이 0 의 `,` 는 센다.
4. 깊이 0 의 `(` 를 만나면 바로 앞 토큰(공백을 건너뛴다)을 본다.
   - 앞 토큰이 `identifier`·`boolean`·`null` 이면 맞닿은 이름 토큰을 이어 이름 구간 하나로 읽는다. 구간 앞 토큰(공백을 건너뛴다)이 `::` 가 아니고, 구간에 오류 토큰이 없고, 구간 원문이 호출 가능한 이름(대소문자 구분)이면 그 호출이 답이다. 그렇지 않으면 이름을 모르는 호출 괄호이므로 찾기를 멈추고 `undefined` 다(`${num(|`, `${event::NUM(|`, `${event:: NUM(|`, `${FORMAT_NUM(한NUM(|`).
   - 앞 토큰이 이름이 아니면(묶음 괄호, 경로 계산 구간) 호출 괄호가 아니다. 그 괄호를 건너뛰고 쉼표 수를 0 으로 되돌려 바깥으로 계속 찾는다(`${FORMAT_NUM((1 + |`, `${EXIST(event::(keys::|`).
5. `${` 를 만나면 감싼 호출이 없으므로 `undefined` 다. `}` 를 먼저 만나면 커서가 표현식 밖이므로 `undefined` 다.

결과적으로 호출의 `(` 토큰이 `offset` 이하에서 끝나고, 그 호출의 `)` 토큰이 `offset` 이하에서 끝나지 않을 때만 그 호출이 감싼다(`${FORMAT_NUM(|)}` 는 감싼다). 토큰 범위는 렉서가 정하므로 결합 문자가 붙어 늘어난 `)` 토큰에 커서가 걸치면 아직 닫히지 않은 것으로 본다. 이름 위나 `(` 앞(`${NU|M(1)}`, `${NUM|(1)}`), 닫는 `)` 뒤(`${NUM(1)|`), 표현식 밖에서는 감싸지 않는다.

### 현재 인자

- `activeParameter` 는 찾은 호출의 깊이에서 커서 앞에 있는 `,` 의 수다. 문자열 안의 쉼표와 안쪽 괄호 안의 쉼표는 세지 않는다.
- 인자 수보다 많으면 그대로 돌려준다(`${NUM(1, |` 는 `NUM`, `1`). 인자 수 오류는 진단이 보고한다.

### monaco 시그니처 제공자

- `registerZslLanguage` 가 언어 id `'zsl'` 에 시그니처 제공자를 등록한다. 기존 semantic tokens·완성 제공자와 같은 목록에 두고 같이 교체·해제한다. `ZslMonaco.languages` 의 `Pick` 에 `registerSignatureHelpProvider` 를 더한다.
- `signatureHelpTriggerCharacters` 는 `(`, `,`, `signatureHelpRetriggerCharacters` 는 `)` 다. 마우스로 인자 안을 클릭할 때 직접 열지 않는다. 그때는 수동 명령으로 연다.
- 모델 길이가 `zsl.maxInputLength` 를 넘으면 원문을 읽지 않고 `null` 을 돌려준다. `signatureHelp()` 가 `undefined` 면 `null` 이다.
- 결과는 시그니처 하나, `activeSignature` `0`, `activeParameter` 는 엔진 값이다. `label` 은 `NAME(p1, p2)`, 각 `ParameterInformation.label` 은 `label` 안 인자 이름의 `[start, end)` 오프셋이다. `documentation` 은 설명 평문이다. 결과의 `dispose()` 는 아무 일도 하지 않는다.
- `signatureHelp()` 예외는 잡지 않는다. Monaco 가 제공자 예외를 격리해 보고한다(취소 예외 제외).
- 시그니처 도움말은 `attachZsl` 없이 `registerZslLanguage` 만으로 동작한다.

### 플레이그라운드

- [ZSL 에디터](../../website/src/playground/ZslMonacoEditor.tsx)가 `monaco-editor/features/parameterHints/register` 를 가져온다.

## 근거와 결과

ZSL 함수에는 오버로드가 없어 시그니처는 늘 하나다. Monaco 의 시그니처 배열과 `activeSignature` 는 어댑터가 만들면 되고, 엔진은 "없음"을 `undefined` 로 드러낸다.

로드맵은 표를 공개하기로 했다. 앱이 커서 위치 없이도 함수 목록과 설명을 쓸 수 있다. 표를 얼려 내보내므로 앱이 엔진의 시그니처를 바꿀 수 없다.

인자 안에서 계산 괄호를 열 때마다 도움말이 사라지면 긴 식을 쓰는 동안 끊긴다. 커서는 여전히 바깥 호출의 같은 인자 안에 있으므로 호출이 아닌 괄호는 건너뛴다. 이름을 모르는 호출 괄호에서 멈추지 않으면 `${NUM(FOO(|` 에서 `NUM` 을 잘못 보여 준다. 이름 구간을 토큰 하나가 아니라 맞닿은 이름 전체로 읽어야 `한NUM(` 을 `NUM` 호출로 오인하지 않는다.

인자 수를 넘었을 때 숨기거나 마지막 인자에 고정하면 실수를 가린다. 쉼표 수를 그대로 돌려주면 위젯은 받는 인자 수를 보여 주되 아무것도 강조하지 않는다.

커서가 호출에 들어갈 때마다 위젯을 열면 에디터 커서 구독과 정리가 더 필요하고 클릭마다 위젯이 뜬다. Monaco 기본 동작을 따르고 수동 명령을 문서에 적는다.

커서가 있는 식까지만 토큰으로 나누면 렉서 오류 우선순위 같은 경계 규칙을 두 경로에서 같게 유지해야 한다. 같은 모델 뒤쪽에 16,000자 한글 식이 있을 때 전체 토큰화는 한 번에 약 11ms 이고 `complete()` 도 같은 비용을 낸다. 입력 한도가 상한이다.

`ZslMonaco` 에 멤버를 더하면 그 멤버가 없는 손수 만든 객체는 컴파일 오류가 난다. 0.x 알파의 공개 타입 변경으로 받아들인다. 실제 monaco 네임스페이스는 그대로 넘길 수 있다.

인자 이름은 표와 함수 문서 두 곳에 있다. 이름을 바꿀 때 두 곳을 함께 고친다.

## 확인 사례

`|` 는 커서다.

| 입력 또는 동작                                                                             | 기대 결과                                                                                 |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `${FORMAT_NUM(event::count, \|`                                                            | `FORMAT_NUM`, `activeParameter` `1`                                                       |
| `${JOIN(event::tags, \|`                                                                   | `JOIN`, `1`                                                                               |
| `${FORMAT_NUM(NUM(\|`                                                                      | `NUM`, `0`                                                                                |
| `${FORMAT_NUM (\|`, `${FORMAT_NUM(\|)}`                                                    | `FORMAT_NUM`, `0`                                                                         |
| `${JOIN(event::tags, ', \|`, `${FORMAT_NUM("a,b", \|`                                      | `JOIN`, `1` / `FORMAT_NUM`, `1`                                                           |
| `${FORMAT_NUM((1 + \|`, `${FORMAT_NUM(1, (2 \|`                                            | `FORMAT_NUM`, `0` / `1`                                                                   |
| `${EXIST(event::(keys::\|`                                                                 | `EXIST`, `0`                                                                              |
| `${FORMAT_NUM(NUM(1), \|`                                                                  | `FORMAT_NUM`, `1`                                                                         |
| `${NUM(1, \|`                                                                              | `NUM`, `1`                                                                                |
| `${num(\|`, `${event::NUM(\|`, `${event:: NUM(\|`, `${NUM(FOO(\|`, `${FORMAT_NUM(한NUM(\|` | `undefined`                                                                               |
| `${NU\|M(1)}`, `${NUM\|(1)}`, `${NUM(1)\|`, `${NUM(1)} \|`, `NUM(\|`(표현식 밖), `${\|`    | `undefined`                                                                               |
| `${NUM(1)} x ${FORMAT_NUM(\|`                                                              | `FORMAT_NUM`, `0`                                                                         |
| `maxInputLength` 를 넘는 원문                                                              | `undefined`                                                                               |
| `signatureHelp(1, 0)`, `signatureHelp('', 1)`                                              | `ZslInvalidSourceTypeError`, `RangeError`                                                 |
| `zslFunctionSignatures`                                                                    | 8개, 위 표의 순서와 인자. 얼어 있다. `signatureHelp()` 결과와 같은 객체다.                |
| `registerZslLanguage` 만 한 모델의 `${FORMAT_NUM(1, \|`                                    | `label` `FORMAT_NUM(number, pattern)`, 둘째 인자 오프셋 `[19, 26)`, `activeParameter` `1` |
| monaco 에서 `${a \|` 또는 입력 한도 초과                                                   | 제공자가 `null`                                                                           |
| 플레이그라운드에서 `${FORMAT_NUM(` 입력 후 `event::count, ` 입력                           | 위젯이 열리고 강조가 `pattern` 으로 옮겨 간다.                                            |
| 플레이그라운드에서 호출 안에 커서를 두고 Ctrl/Cmd+Shift+Space                              | 위젯이 열린다.                                                                            |

## 관련 로드맵

- [alpha.8 함수 시그니처](../roadmap/0.2.0-alpha/alpha.8.md)
- [ADR 0033 플레이그라운드 monaco 통합](0033-playground-monaco-integration.md)
- [ADR 0036 스키마와 경로 완성](0036-schema-path-completion.md)
- [ADR 0037 함수 이름과 최상위 키 완성](0037-function-name-completion.md)
