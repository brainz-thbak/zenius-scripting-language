# 0.2.0-alpha.6 스키마와 경로 완성

에디터마다 받은 스키마로 `::` 뒤의 키 후보를 보여 준다.

| 구성      | 예시                                       | 적용 규칙                                                                                     |
| --------- | ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| 스키마    | `[{ name: 'event', fields: [...] }]`       | 컨텍스트가 가질 키의 트리다. 배열 순서가 후보 순서다.                                         |
| 경로 완성 | `${event::`                                | 커서 앞 경로의 하위 키를 후보로 낸다.                                                         |
| 따옴표 키 | `${event::'감`                             | 식별자가 될 수 없는 키는 문자열 구간 `'감시설정명'` 으로 넣는다. [경로 연산자](../../path.md) |
| 교체 범위 | `${event::se\|v}`                          | 편집 중인 키 구간 전체를 후보로 바꾼다. 닫히지 않은 문자열은 여는 따옴표부터 커서까지 바꾼다. |
| 에디터    | `attachZsl(monaco, editor, { getSchema })` | 완성 제공자가 호출될 때마다 그 모델에 연결된 `getSchema()` 를 읽는다.                         |

```ts
const fields: ZslSchema = [
  { name: 'event', fields: [{ name: 'severity' }, { name: '감시설정명' }] },
]
zsl.complete('${event::', 9, { schema: fields })
// { span: { start: 9, end: 9 }, items: [{ kind: 'pathKey', text: 'severity', key: 'severity' }, …] }

const handle = attachZsl(monaco, editor, { getSchema: () => fields })
```

Zenius SIEM FE 의 컨텍스트는 감시설정에 따라 키가 정해진다. 검색어 감시설정은 대상 인덱스 매핑에 따라 `lastdoc` 하위 키가,
SQL 감시설정은 쿼리의 결과 컬럼이 키가 된다. 사용자가 로그 유형이나 쿼리를 바꾸면 편집 중인 템플릿의 컨텍스트도 바뀐다.

이 버전에서 정한 것:

- **스키마 타입** — `ZslSchema = readonly ZslSchemaField[]`, `ZslSchemaField = { readonly name: string; readonly fields?: ZslSchema | undefined }` 다. 키 이름과 하위 키만 받는다. 라벨·설명·값 타입·배열 원소는 이후 버전에서 선택 속성으로 더한다. [ADR 0036](../../adr/0036-schema-path-completion.md#스키마)
- **엔진 API** — `ZSL` 인스턴스 메서드 `complete(source, offset, { schema })` 가 `{ span, items }` 를 돌려준다. 모든 후보가 같은 `span` 을 바꾼다. 입력 한도를 넘으면 빈 결과다. [ADR 0036](../../adr/0036-schema-path-completion.md#엔진-api)
- **경로 자리와 교체 범위** — `::` 에 붙은 구간에서만 후보를 낸다. 계산 구간 뒤, `::` 앞이나 `::` 와 편집 중 구간 사이의 공백, 닫힌 따옴표 뒤, 첫 구간에서는 후보가 없다. `::` 바로 뒤 커서는 오른쪽이 공백이어도 그 자리에 넣는다. 최상위 키는 [alpha.7](alpha.7.md) 이 낸다. 접두사는 대소문자를 무시한다. [ADR 0036](../../adr/0036-schema-path-completion.md#경로-자리)
- **monaco 등록** — `registerZslLanguage` 가 완성 제공자를 등록한다. `attachZsl` 은 `getSchema` 를 모델 객체별로 기억하고, 한 모델을 여러 에디터가 보면 마지막 연결의 스키마를 쓴다. `getSchema()` 예외는 monaco 가 보고한다(취소 예외 제외). [ADR 0036](../../adr/0036-schema-path-completion.md#monaco-완성-제공자)
- **플레이그라운드** — 제안 위젯은 `suggestController.js` 를 직접 가져와 켜고, `wordBasedSuggestions: 'off'` 로 문서 단어 후보를 끈다. [ADR 0036](../../adr/0036-schema-path-completion.md#플레이그라운드)

## 구현 범위

설계 결정은 [ADR 0036](../../adr/0036-schema-path-completion.md) 을 따른다.

- 엔진의 완성 함수는 원문, 커서 오프셋, 스키마를 받아 후보 목록과 교체할 범위를 돌려준다. 커서가 경로 구간에 있는지는 alpha.1 의 토큰 목록으로 판단한다. 오류를 견디는 파서가 필요하지 않다. 문자열 구간의 키는 토큰 범위의 원문을 다시 풀어 얻는다.
  - `ZslSchema`, `ZslSchemaField`, `ZslCompleteOptions`, `ZslCompletion`, `ZslCompletionItem` 을 [패키지 진입점](../../../src/zsl/index.ts)에서 내보낸다.
- monaco 의 제공자 등록은 언어 단위 전역이다. [언어 등록](../../../src/monaco/register-language.ts)이 완성 제공자를 semantic tokens 제공자와 같은 수명으로 등록하고 `ZslMonaco` 에 `registerCompletionItemProvider` 를 더한다. [에디터 연결](../../../src/monaco/attach-zsl.ts)의 `attachZsl` 이 `model → getSchema` 를 내부 `WeakMap` 으로 관리하고, 완성 제공자는 호출될 때 그 모델의 `getSchema()` 를 읽는다. 한 화면의 여러 에디터가 각자 스키마를 쓰고, 스키마가 바뀌면 다음 완성 호출이 새 값을 읽는다. 다시 등록하지 않는다.
- 플레이그라운드는 컨텍스트 JSON 에서 스키마를 만든다. 컨텍스트를 고치면 다음 완성에 반영된다. [ZSL 에디터](../../../website/src/playground/ZslMonacoEditor.tsx)에 `suggestController.js` import 와 `wordBasedSuggestions: 'off'` 를 더한다. [플레이그라운드](../../../website/src/pages/index.tsx)
- [공개 API](../../api.md), [Monaco Editor 연동](../../api-reference/monaco.md)에 계약을 쓰고, API 참조에 `complete` 문서를 더해 목차·사이드바·`llms.txt` 에 넣는다.
- 패키지 버전을 `0.2.0-alpha.6` 으로 올린다.

## 범위 밖

- 첫 구간(최상위 키)과 함수 이름 후보([alpha.7](alpha.7.md)), 함수 시그니처([alpha.8](alpha.8.md)).
- 라벨·설명 표시, 값 타입으로 `COUNT`·`JOIN` 인자 후보 좁히기, 배열 인덱스 후보.
- 계산 구간 뒤의 하위 키, `::` 앞뒤 공백을 고치는 완성.
- 한 모델을 공유하는 여러 에디터에서 에디터별 스키마.

## 확인 기준

### 자동 확인

스키마 `[{ name: 'event', fields: [{ name: 'severity' }, { name: '감시설정명' }] }]` 기준이다. `|` 는 커서다.

| 입력 또는 동작                                                              | 기대 결과                                                                                             |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `${event::\|` 에서 완성                                                     | 후보 `severity`, `'감시설정명'`, 교체 범위 `[9, 9)`                                                   |
| `${event::'감\|` 에서 완성                                                  | 후보 `'감시설정명'`, 교체 범위가 여는 따옴표부터 커서까지다.                                          |
| `${event::sev\|` 에서 완성                                                  | 후보 `severity`, 교체 범위가 `sev` 다.                                                                |
| `${event::se\|v}` 에서 완성                                                 | 후보 `severity`, 교체 범위가 `sev` 전체다.                                                            |
| `${a} 텍\|스트` 에서 완성                                                   | 후보가 없다.                                                                                          |
| `${eve\|`, `${event::(k)::\|`, `${event:: sev\|`, `${event::'감시설정명'\|` | 후보가 없다.                                                                                          |
| 따옴표·역슬래시·줄바꿈이 든 키, U+0001 이 든 키                             | 넣은 원문이 같은 키를 읽고, U+0001 키는 후보에 없다.                                                  |
| `attachZsl` 후 `getSchema` 가 돌려주는 키가 바뀐 뒤 완성                    | 바뀐 키가 후보로 나온다. 다시 등록하지 않는다.                                                        |
| 같은 페이지의 두 에디터(서로 다른 모델)에 서로 다른 `getSchema`             | 각 에디터의 완성 후보가 자기 스키마를 따른다.                                                         |
| 그 모델의 스키마를 맡은 연결을 해제하거나 모델을 바꾼 뒤 이전 모델에서 완성 | 경로 후보가 없다.                                                                                     |
| 검사 명령                                                                   | `typecheck`, `lint`, `format:check`, Vitest, `build`, `npm pack --dry-run`, 웹사이트 빌드가 통과한다. |

### 사람 확인

| 입력 또는 동작                                                                                                      | 기대 결과                                                                |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 플레이그라운드에서 `${event::` 입력                                                                                 | 제안 위젯이 열리고 컨텍스트 키가 나온다. 문서 단어 후보가 섞이지 않는다. |
| 컨텍스트 `event` 에 `감시설정명` 키를 더한 뒤 `${event::sev}` 의 `sev` 뒤, `${event::'감}` 의 `감` 뒤에서 후보 선택 | 키가 들어가고 `}` 와 뒤 문서가 그대로다.                                 |
| 컨텍스트 JSON 에 키를 더한 뒤 다시 완성                                                                             | 더한 키가 후보로 나온다.                                                 |
| 1행과 마지막 행에서 위젯                                                                                            | 패널에 잘리거나 고정 내비게이션에 가려지지 않는다.                       |
