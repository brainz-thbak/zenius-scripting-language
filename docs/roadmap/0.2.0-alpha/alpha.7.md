# 0.2.0-alpha.7 함수 이름 완성

표현식의 피연산자 자리에서 쓰다 만 이름에 맞는 함수, 전용 구문, 스키마의 최상위 키를 후보로 보여 준다.

| 구성      | 예시    | 적용 규칙                                                                                     |
| --------- | ------- | --------------------------------------------------------------------------------------------- |
| 등록 함수 | `${FOR` | `FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE` 중 앞부분이 맞는 이름을 낸다. 대소문자는 무시한다. |
| 전용 구문 | `${CO`  | `EXIST`, `COUNT`, `JOIN`, `CONTAINS` 중 앞부분이 맞는 이름을 낸다.                            |
| 최상위 키 | `${eve` | 스키마의 최상위 키 중 앞부분이 맞는 키를 `event::` 처럼 `::` 를 붙여 낸다.                    |

```ts
zsl.complete('${FOR', 5)
// { span: { start: 2, end: 5 }, items: [{ kind: 'function', text: 'FORMAT_NUM' }, { kind: 'function', text: 'FORMAT_DATE' }] }

zsl.complete('${co', 4, { schema: [{ name: 'count' }] })
// items: [{ kind: 'pathKey', text: 'count::', key: 'count' }, { kind: 'function', text: 'COUNT' }, { kind: 'function', text: 'CONTAINS' }]
```

함수 목록과 인자 규칙은 [내장 함수 등록](../../../src/functions/functions.ts)에 있지만 공개 API 가 아니다.
`EXIST` · `COUNT` · `JOIN` · `CONTAINS` 는 등록 함수가 아니라 파서가 처리하는 전용 구문이라 이 목록에 없다. [파서](../../../src/parser/parser.ts)

경로의 첫 구간도 함수 이름과 같은 피연산자 자리라서 최상위 키 후보를 이 버전에서 낸다. 키의 따옴표·이스케이프 규칙은 [alpha.6](alpha.6.md) 을 따른다.

이 버전에서 정한 것:

- **후보 종류** — 등록 함수와 전용 구문은 `kind: 'function'`, 최상위 키는 `kind: 'pathKey'` 다. `ZslCompletionItem` 은 판별 유니온이 되고 `key` 는 `pathKey` 에만 있다. [ADR 0037](../../adr/0037-function-name-completion.md#후보-종류와-타입)
- **피연산자 자리** — 앞 토큰이 `${`, `(`, `,`, 연산자, `?` 이거나 짝 없는 `?` 뒤의 `:` 인 자리다. 오른쪽에 `::` 가 붙은 첫 구간과 `EXIST`·`COUNT`·`JOIN`·`CONTAINS` 바로 뒤 `(` 에서 시작하는 경로 첫 구간에서는 키만, 뒤에 `(` 가 오는 이름에서는 함수만 낸다. 그 경로 첫 구간에서 뒤에 `(` 가 오면 후보가 없다. 경로의 계산 구간 `(…)` 안은 일반 피연산자 자리다. 피연산자 자리의 문자열 안, 숫자에 붙은 이름, 짝 없는 `?` 가 없는 `:` 뒤, 편집 중인 이름 없이 다음 토큰이 이미 피연산자를 시작하는 빈 구간(`${1 + | 2}`)에서는 후보가 없다. 판정은 앞뒤 토큰만 보고, 이미 문법 오류인 식 안의 후보는 진단에 맡긴다. [ADR 0037](../../adr/0037-function-name-completion.md#피연산자-자리)
- **넣을 원문** — 함수는 이름만 넣고 `(` 를 넣지 않는다. 최상위 키는 `::` 를 붙여 넣는다. 오른쪽에 `::` 가 이미 붙어 있으면 붙이지 않는다. [ADR 0037](../../adr/0037-function-name-completion.md#접두사와-넣을-원문)
- **후보 순서** — 최상위 키(스키마 순서) → 등록 함수(등록 순서) → 전용 구문. [ADR 0037](../../adr/0037-function-name-completion.md#후보-순서)
- **스키마** — 스키마가 없으면 함수 후보만 낸다. 키를 낼 수 있는 자리에서만 스키마를 읽고, 잘못된 스키마는 그 자리에서 `TypeError` 다. monaco 는 입력 한도 초과와, 트리거 문자 `:` 로 불렸는데 커서 앞이 `::` 가 아닌 경우를 빼면 매 완성에서 `getSchema()` 를 부른다. [ADR 0037](../../adr/0037-function-name-completion.md#스키마)
- **monaco** — 함수 후보는 `CompletionItemKind.Function`, 키는 `Property` 로 표시한다. 트리거 문자 `:` 는 `::` 를 완성한 때만 후보를 낸다. `::` 로 끝나는 후보를 고르면 하위 키 완성을 다시 요청한다. [ADR 0037](../../adr/0037-function-name-completion.md#monaco-완성-제공자)

## 구현 범위

설계 결정은 [ADR 0037](../../adr/0037-function-name-completion.md) 을 따른다.

- 등록 함수와 전용 구문을 한 표에 둔 호출 가능한 이름 표를 [호출 가능한 이름 모듈](../../../src/callable-names.ts)에 만든다. 등록 함수 이름은 `builtinFunctions` 에서 파생한다. 파서·하이라이트·완성이 이 원본 하나를 읽는다. 함수 이름 후보는 이 표에서 나온다. 표는 아직 공개하지 않는다. [ADR 0032](../../adr/0032-highlight-token-classification.md#식별자와-경로함수-분류)
- 커서 위치 판정은 [경로 자리 판정](../../../src/completion/path-position.ts)을 넓힌 모듈 하나가 맡아 `::` 뒤 경로 자리와 피연산자 자리를 구별해 돌려준다. alpha.1 의 토큰 목록으로 판단한다. alpha.8 시그니처 도움말이 같은 판정을 쓴다.
- alpha.6 의 `ZSL#complete` 가 함수 이름 후보와 최상위 키를 함께 낸다. 스키마가 없어도 함수·전용 구문 후보를 내고, `registerZslLanguage` 의 완성 제공자는 `attachZsl` 로 스키마를 연결하지 않은 모델에서도 이 후보를 보여 준다. [ADR 0036](../../adr/0036-schema-path-completion.md#근거와-결과)
- `ZslCompletionItem` 을 판별 유니온으로 바꾸고 [패키지 진입점](../../../src/zsl/index.ts)의 내보내기를 유지한다.
- [완성 제공자](../../../src/monaco/completion.ts)가 `kind` 를 후보 종류에 맞추고, 트리거 문자 `:` 규칙과 `::` 로 끝나는 후보의 제안 다시 열기를 더한다.
- EBNF 의 `builtin function`·`exist`·`list operation` 이름과 표의 이름이 일치하는지 확인한다. [EBNF](../../../spec/zsl.ebnf)
- [공개 API](../../api.md), [`complete`](../../api-reference/complete.md), [Monaco Editor 연동](../../api-reference/monaco.md)에 계약을 쓴다.
- 패키지 버전을 `0.2.0-alpha.7` 로 올린다.

## 범위 밖

- 함수 시그니처와 인자 이름([alpha.8](alpha.8.md)).
- 함수 후보의 설명·문서 표시, 라벨과 넣을 원문을 다르게 두는 표시.
- 값 타입으로 후보 좁히기, 컨텍스트 값을 평가해 계산 구간의 하위 키 내기.
- 피연산자 자리 문자열 안의 키 후보.

## 확인 기준

### 자동 확인

스키마 `S = [{ name: 'event', fields: [{ name: 'severity' }] }, { name: 'count' }, { name: '감시설정명' }]` 기준이다. `|` 는 커서다.

| 입력 또는 동작                                                                                | 기대 결과                                                                                             |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 스키마 없이 `${FOR\|` 에서 완성                                                               | 후보 `FORMAT_NUM`, `FORMAT_DATE`, 교체 범위 `[2, 5)`                                                  |
| 스키마 없이 `${for\|` 에서 완성                                                               | 후보 `FORMAT_NUM`, `FORMAT_DATE`                                                                      |
| 스키마 `[{ name: 'event' }]` 로 `${CO\|` 에서 완성                                            | 후보 `COUNT`, `CONTAINS`                                                                              |
| 스키마 `[{ name: 'event' }]` 로 `${eve\|` 에서 완성                                           | 후보 `event::`                                                                                        |
| `S` 로 `${co\|` 에서 완성                                                                     | 후보 `count::`, `COUNT`, `CONTAINS` 순서                                                              |
| `S` 로 `${감\|` 에서 완성                                                                     | 후보 `'감시설정명'::`                                                                                 |
| `S` 로 `${CO\|::level}` 에서 완성                                                             | 후보 `count`                                                                                          |
| `S` 로 `${EXIST(co\|` 에서 완성                                                               | 후보 `count::`                                                                                        |
| `S` 로 `${FOR\| (1, 2)}` 에서 완성                                                            | 후보 `FORMAT_NUM`, `FORMAT_DATE`, 교체 범위 `[2, 5)`                                                  |
| `S` 로 `${1 + \|}` 에서 완성                                                                  | 후보 `event::`, `count::`, `'감시설정명'::`, 이어서 함수 이름 8개                                     |
| `S` 로 `${true?event::level:CO\|` 에서 완성                                                   | 후보 `count::`, `COUNT`, `CONTAINS`                                                                   |
| `S` 로 `${event::CO\|` 에서 완성                                                              | 함수 이름 후보가 없다.                                                                                |
| `S` 로 `${event:\|`, `${'FO\|`, `${1FO\|`, `${EXIST(CO\|(1))}`, `${1 + \| 2}`, `${1 + \| -2}` | 후보가 없다.                                                                                          |
| `{ schema: {} }` 로 `${FOR\|`                                                                 | `TypeError`                                                                                           |
| `attachZsl` 없이 `registerZslLanguage` 만 한 모델                                             | `${FOR` 에서 함수 후보가 `CompletionItemKind.Function` 으로 나온다.                                   |
| monaco 에서 트리거 문자 `:` 로 `${event:` 완성                                                | 후보가 없다.                                                                                          |
| EBNF 의 호출 이름                                                                             | 이름 표와 같다.                                                                                       |
| 검사 명령                                                                                     | `typecheck`, `lint`, `format:check`, Vitest, `build`, `npm pack --dry-run`, 웹사이트 빌드가 통과한다. |

### 사람 확인

| 입력 또는 동작                                    | 기대 결과                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| 플레이그라운드에서 `${FOR` 입력                   | 제안 위젯에 함수 아이콘으로 `FORMAT_NUM`, `FORMAT_DATE` 가 나온다. |
| 플레이그라운드에서 `${eve` 입력 후 `event::` 선택 | `event::` 가 들어가고 하위 키 제안이 다시 열린다.                  |
| 플레이그라운드에서 `${event::` 를 입력하는 동안   | 첫 `:` 에서 함수 목록이 뜨지 않는다.                               |
