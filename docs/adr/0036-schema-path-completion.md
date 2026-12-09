# 0036 스키마와 경로 완성

## 배경

alpha.6 은 에디터마다 받은 스키마로 `::` 뒤의 키 후보를 보여 준다. Zenius SIEM FE 의 컨텍스트 키는 감시설정에 따라 정해진다. 검색어 감시설정은 인덱스 매핑의 `lastdoc` 하위 키, SQL 감시설정은 쿼리의 결과 컬럼이 키다. 사용자가 로그 유형이나 쿼리를 바꾸면 편집 중인 템플릿의 스키마도 바뀌고, 한 화면에 에디터가 여럿일 수 있다. [alpha.6 로드맵](../roadmap/0.2.0-alpha/alpha.6.md)

이미 정한 것은 다음과 같다.

- 진단·완성 API 는 `ZSL` 인스턴스 메서드로 둔다. [alpha.1 로드맵](../roadmap/0.2.0-alpha/alpha.1.md) · [ADR 0028](0028-diagnostics-api-contract.md)
- 완성은 공개 토큰 목록에 기댄다. 토큰은 리터럴 값을 담지 않고 원문은 범위로 읽는다. [ADR 0026](0026-public-token-contract.md) · [ADR 0030](0030-diagnostics-scope-and-inputs.md)
- 언어 단위 제공자는 `registerZslLanguage` 가 등록하고 반환 핸들이 해제한다. [ADR 0031](0031-monaco-entry-and-language-registration.md)
- `attachZsl` 의 첫 인자는 `setModelMarkers` 만 요구한다. 한 모델에는 동시에 한 연결만 둔다. [ADR 0035](0035-editor-diagnostic-markers.md)

공개 토큰과 `monaco-editor` 0.57.0 에서 확인한 사실은 다음과 같다. 괄호 안 경로는 `monaco-editor/esm/vs/` 아래 소스다.

- 경로 위치는 토큰 종류와 범위로 판별된다. `${event::'감` 의 마지막 토큰은 `string[9,11)` 이고 `terminated: false` 다. 닫히지 않은 문자열 토큰은 원문 끝까지 이어져 `${event::'감}` 에서는 `}` 까지 `[9,12)` 를 덮는다.
- `${event::sev`, `${event:: sev`, `${event ::sev` 는 토큰 종류가 같고 범위만 다르다. 경로 문법은 `::` 앞뒤 공백을 허용하지 않는다. [경로 연산자](../path.md)
- 따옴표 없이 쓴 비ASCII 글자는 `UNEXPECTED_CHARACTER` 오류가 붙는다. 식별자 시작 문자(`ID_Start`)면 `identifier` 토큰, 아니면 `error` 토큰이다. `${event::감시` 는 `identifier[9,10)`, `identifier[10,11)` 이고, `${event::🙂` 은 `error[9,11)` 이다. 결합 문자는 앞 글자와 한 토큰이 된다.
- `${event::(keys::field)::` 의 하위 키는 `keys::field` 의 평가 값에 따라 달라진다.
- ZSL 문자열은 `\t`, `\n`, `\r` 이 아닌 U+0000~U+001F 를 직접 쓰거나 이스케이프로 쓸 수 없다. [언어 명세](../language.md) · [EBNF](../../spec/zsl.ebnf)
- 완성 제공자는 `languages.registerCompletionItemProvider(selector, provider)` 로 등록한다. `provideCompletionItems` 는 모델·위치·문맥·취소 토큰을 받고 에디터는 받지 않는다. 받는 모델은 `editor.getModel()` 과 같은 객체다. (`editor/contrib/suggest/browser/suggest.js`, `suggestModel.js`)
- 공개 선언은 항목 범위가 한 줄이고 요청 위치를 포함해야 한다고 정한다. 런타임은 여러 줄이거나 요청과 다른 줄인 범위의 항목을 버리고, 같은 줄에서 요청 위치를 포함하는지는 검사하지 않는다. 제공자 예외는 `onUnexpectedExternalError` 로 보고하고 다음 제공자로 넘어간다. 취소 예외는 보고하지 않는다. (`suggest.js`, `base/common/errors.js`)
- monaco 는 제공자 결과를 범위 시작부터 커서까지의 원문과 `filterText ?? label` 로 다시 퍼지 필터링한다. 위젯 순서는 퍼지 점수, 단어 거리, 그다음 `sortText`(비어 있으면 `label`)로 정한 순서다. 결과가 `incomplete` 여도 제공자를 다시 부를지는 monaco 가 커서 앞 단어로 정한다. 다시 부르지 않으면 위젯은 이전 결과를 다시 필터링해 보여 주거나 닫는다. (`completionModel.js`, `suggest.js`, `suggestModel.js`)
- 빠른 제안이나 수동 완성에서 ZSL 제공자가 빈 결과를 주면 `'*'` 로 등록된 단어 기반 제공자가 문서 단어를 후보로 낸다. 트리거 문자 요청은 그 문자를 등록한 제공자만 부르므로 단어 기반 제공자로 넘어가지 않는다. 에디터 옵션 `wordBasedSuggestions: 'off'` 로 끈다. 이 옵션은 전역 에디터 설정이라 같은 페이지의 다른 monaco 에디터에도 적용된다. (`editor/browser/services/editorWorkerService.js`, `editor.api.d.ts` 의 `IGlobalEditorOptions`)
- `features/suggest/register` 는 `suggestInlineCompletions.js` 만 가져온다. 제안 위젯과 수동 완성 동작은 `editor/contrib/suggest/browser/suggestController.js` 가 등록한다. `suggestInlineCompletions.js` 는 모든 언어에 인라인 완성 제공자를 등록하고, `quickSuggestions` 는 인라인 제공자가 있는지에 따라 동작이 달라진다.

## 결정

### 스키마

```ts
export type ZslSchema = readonly ZslSchemaField[]

export interface ZslSchemaField {
  readonly name: string
  readonly fields?: ZslSchema | undefined
}
```

- 스키마는 최상위 컨텍스트 키의 목록이다. 배열 순서가 후보 순서다.
- `name` 은 실제 키 문자열이다. 빈 문자열, 비ASCII, `__proto__` 도 키다.
- `fields` 가 없으면 하위 키를 모르는 값이다. `fields: []` 는 하위 키가 없는 객체다. 둘 다 그 아래에서 후보가 없다.
- 배열 값은 alpha.6 에서 `fields` 없는 값으로 둔다.
- 같은 부모 아래 같은 `name` 이 여럿이면 처음 것만 쓴다.
- 라벨·설명·값 타입·배열 원소는 이후 버전에서 선택 속성으로 더한다.
- `complete()` 는 경로를 따라 읽는 노드만 검사한다. 노드 목록이 배열이 아니거나, `name` 이 문자열이 아니거나, `fields` 가 배열도 `undefined` 도 아니면 `TypeError` 를 던진다.

### 엔진 API

```ts
export interface ZslCompleteOptions {
  readonly schema?: ZslSchema | undefined
}

export interface ZslCompletion {
  readonly span: SourceSpan
  readonly items: readonly ZslCompletionItem[]
}

export interface ZslCompletionItem {
  readonly kind: 'pathKey'
  readonly text: string
  readonly key: string
}

complete(source: string, offset: number, options?: ZslCompleteOptions): ZslCompletion
```

- `@rnd2/zsl` 의 `ZSL` 인스턴스 메서드다. 생성자에서 바인딩한다. 본체 선언에 monaco 타입이 없다.
- `span` 은 모든 후보가 바꿀 원문 범위다. UTF-16 반개구간이고 `span.start ≤ offset ≤ span.end` 다. 후보가 없으면 `[offset, offset)` 이다.
- `text` 는 `span` 자리에 넣을 원문이다. `key` 는 따옴표와 이스케이프가 없는 스키마 키다.
- `source` 가 문자열이 아니면 `ZslInvalidSourceTypeError`, `offset` 이 `0` 이상 `source.length` 이하의 정수가 아니면 `RangeError` 를 던진다.
- `source.length` 가 `maxInputLength` 를 넘으면 원문을 읽지 않고 빈 결과를 돌려준다.
- 스키마가 없거나, 경로 자리가 아니거나, 맞는 키가 없으면 빈 결과다. 편집 중 문법 오류는 빈 결과의 이유가 아니다.
- alpha.7 은 같은 메서드에 `kind: 'function'` 후보를 더한다. alpha.8 시그니처 도움말은 별도 메서드로 두고 내부 커서 위치 판정만 함께 쓴다.

### 경로 자리

커서가 다음을 모두 만족할 때만 후보를 낸다.

1. 템플릿 표현식 안에 있다. `${` 바로 뒤부터 대응하는 `}` 앞까지, 닫히지 않았으면 원문 끝까지다.
2. `pathSeparator` 바로 뒤에 있거나, `pathSeparator` 에 붙은 편집 중 구간 토큰 위에 있다. 편집 중 구간 토큰은 `identifier`·`boolean`·`null`(맞닿은 이 토큰들은 한 구간으로 본다)과 `string` 이다. 구간에 맞닿은 `number`·`error`·`string`·`leftParen` 토큰이 섞이면 후보가 없다. `::` 바로 뒤 커서의 오른쪽에 이런 토큰이 붙어 있어도 후보가 없다. 문자열 토큰 전체를 바꿀 때는 바로 뒤에 `identifier`·`boolean`·`null` 토큰이 붙어도 후보가 없다. 문자열을 커서까지만 바꿀 때는 토큰 뒤를 검사하지 않는다. 커서가 `::` 두 글자 사이면 후보가 없다.
3. `::` 앞의 구간들이 맞닿아 이어진 정적 구간이다. 정적 구간은 오류 없는 `identifier`·`boolean`·`null` 과 오류 없이 닫힌 `string` 이다. `)::` 처럼 앞이 계산 구간이면 후보가 없다.
4. 첫 구간 바로 앞 토큰이 없거나 피연산자가 시작할 수 있는 자리(`templateOpen`, `leftParen`, `comma`, `operator`, `question`, `colon`)다.
5. 구간과 `::` 사이에 공백이 없다. 공백은 토큰 범위가 맞닿는지로 판단한다.

앞 구간은 스키마에서 차례로 찾는다. 문자열 구간은 이스케이프를 풀어 키로 쓴다. 정확히 같은 이름을 먼저 찾고, 없으면 NFC 로 맞는 이름이 하나일 때 그것을 쓴다. 컨텍스트 조회와 같은 규칙이다. 앞 키를 찾지 못하거나 하위 키가 없으면 후보가 없다.

alpha.6 은 첫 구간을 완성하지 않는다. `${eve` 에서는 후보가 없다. 최상위 키는 [alpha.7](../roadmap/0.2.0-alpha/alpha.7.md) 이 함수 이름과 함께 낸다.

### 교체 범위

| 커서 자리                                           | `span`                                                            |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| `::` 바로 뒤, 붙은 구간 없음                        | `[offset, offset)`                                                |
| `identifier`·`boolean`·`null` 구간 위               | 구간 전체. `${event::se\|v}` 는 `[9, 12)`                         |
| 닫힌 문자열 안(여는 따옴표 뒤, 닫는 따옴표 앞)      | 문자열 토큰 전체. `${event::'감\|시'}` 는 `[9, 13)`               |
| 닫힌 문자열 안, 커서 뒤 토큰 부분에 `}`·`${`·줄바꿈 | 여는 따옴표부터 커서까지. `${event::'se\|} a ${'t'}` 는 `[9, 12)` |
| 닫히지 않은 문자열 안                               | 여는 따옴표부터 커서까지. `${event::'감\|}` 는 `[9, 11)`          |

- 닫힌 문자열의 닫는 따옴표 뒤는 끝난 구간이라 후보가 없다.
- 닫지 않은 따옴표가 뒤 표현식의 따옴표와 짝이 되면 문자열 토큰이 뒤 문서를 덮는다. 앞 표현식의 `}` 를 아직 치지 않았으면 덮인 부분에 `}` 없이 `${` 만 있다. 커서 뒤 토큰 부분에 `}`·`${`·줄바꿈이 있으면 닫히지 않은 문자열처럼 커서까지만 바꿔 뒤 문서를 지우지 않는다.
- `::` 바로 뒤 커서의 오른쪽에 공백을 건너 다른 토큰이 있어도 `[offset, offset)` 에 넣는다.
- 문자열 구간의 여는 따옴표부터 커서까지에 줄바꿈, 쓸 수 없는 문자나 이스케이프가 있거나, 끝이 완성되지 않은 이스케이프면 후보가 없다. 커서 뒤의 문자열 오류는 후보를 막지 않는다. 커서까지만 바꾸면 커서 뒤 원문은 그대로 남고, 토큰 전체를 바꾸면 오류도 함께 바뀐다.

### 접두사와 넣을 원문

- 접두사는 `span.start` 부터 커서까지다. 문자열이면 여는 따옴표를 떼고 이스케이프를 푼다.
- 키와 접두사를 대소문자를 무시한 앞부분 일치로 거른다. 접두사는 정규화하지 않는다.
- 따옴표 없이 편집 중이면 키가 `/^[A-Za-z_][A-Za-z0-9_]*$/` 일 때 그대로 넣는다. `true`·`false`·`null` 도 그대로 넣는다. 그 밖의 키는 작은따옴표로 감싼다.
- 따옴표로 시작했으면 그 따옴표로 모든 키를 감싼다.
- 감쌀 때 `\` 는 `\\`, 감싼 따옴표는 `\'` 또는 `\"`, LF·CR·탭은 `\n`·`\r`·`\t` 로 쓴다.
- 나머지 U+0000~U+001F 가 든 키는 후보에서 뺀다.

### monaco 완성 제공자

- `registerZslLanguage` 가 `'zsl'` 완성 제공자를 semantic tokens 제공자와 같은 수명으로 등록한다. 재호출하면 교체하고 핸들의 `dispose()` 가 해제한다. `ZslMonaco.languages` 에 `registerCompletionItemProvider` 를 더한다. ADR 0031 의 등록 규칙과 ADR 0035 의 "`ZslMonaco` 와 `registerZslLanguage` 는 바꾸지 않는다" 를 이 결정으로 보완한다.
- 제공자는 `registerZslLanguage` 의 `zsl` 인스턴스로 `complete()` 를 부른다. `model.getValueLength()` 가 `maxInputLength` 를 넘으면 원문을 읽지 않고 빈 결과를 돌려준다.
- 트리거 문자는 `:`, `'`, `"` 다.
- 오프셋은 `model.getOffsetAt(position)` 으로 얻는다. `span` 의 양 끝을 `getPositionAt` 으로 바꾼 범위 하나를 항목의 `range` 로 쓴다. 범위가 한 줄이 아니면 후보를 내지 않는다.
- 항목은 `label`·`insertText` 가 `text`(위젯이 `$(…)` 를 아이콘으로 그리지 않게 `label` 의 표시만 이스케이프한다), `kind` 가 `CompletionItemKind.Property` 값 `9`, `sortText` 가 스키마 순서를 0 으로 채운 번호다. 점수와 거리가 같은 후보 사이에서 스키마 순서가 지켜진다. `filterText` 는 `span.start` 부터 커서까지의 원문이고, 비어 있으면 `text` 다. 결과는 `incomplete: true` 로 돌려줘 monaco 가 다시 요청할 때마다 엔진이 다시 거른다. monaco 가 다시 요청하지 않는 입력에서 위젯에 남은 목록은 이전 엔진 결과를 monaco 가 거른 것이라 새 엔진 결과와 다를 수 있다.
- `monaco-editor` 는 타입으로만 가져온다.

### 에디터별 스키마

- `AttachZslOptions` 에 `getSchema?: (() => ZslSchema | undefined) | undefined` 를 더한다. `attachZsl` 의 첫 인자 타입은 바꾸지 않는다.
- 모듈의 `WeakMap` 이 모델 객체마다 마지막으로 그 모델을 맡은 연결과 그 연결의 `getSchema` 를 기억한다. 제공자는 호출될 때마다 그 모델의 `getSchema()` 를 읽는다. 다시 등록하지 않는다.
- 연결이 모델을 맡으면(연결 시점, 모델 교체) 그 모델의 항목을 자기 것으로 바꾼다. 모델 교체·`dispose()`·에디터 해제·연결 시점 예외로 정리할 때는 자기 것인 항목만 지운다.
- 한 모델을 두 에디터가 보면 마지막으로 그 모델을 맡은 연결의 스키마를 쓴다. 에디터마다 다른 스키마를 쓰려면 모델을 따로 만든다.
- `getSchema()` 가 예외를 던지면 잡지 않는다. monaco 가 보고하고(취소 예외 제외) 편집은 계속된다.
- 경로 완성에는 `registerZslLanguage` 와 `attachZsl(…, { getSchema })` 가 둘 다 필요하다.

### 플레이그라운드

- 실행에 쓰는 컨텍스트 파싱 결과에서 스키마를 만든다. 일반 객체는 `Object.entries` 순서로 `fields` 를 만들고, 배열·`null`·원시값은 `fields` 없는 값이다. 파싱 실패나 객체가 아닌 컨텍스트는 빈 스키마다.
- 스키마를 에디터 컴포넌트의 최신 값 참조에 두고 `attachZsl(monaco, editor, { getSchema: () => latest.current.schema })` 로 연결한다.
- `monaco-editor/editor/contrib/suggest/browser/suggestController.js` 를 다른 기능 import 와 함께 `defineTheme`, `registerZslLanguage`, `editor.create` 보다 먼저 가져온다. `features/suggest/register` 는 가져오지 않는다. ADR 0033 의 "alpha.6~7 의 suggest" 기능 import 는 이 경로다.
- 에디터 옵션에 `wordBasedSuggestions: 'off'` 를 둔다. 제안 위젯이 패널에 잘리거나 고정 내비게이션에 가려지면 hover 와 같은 방식으로 스타일을 보정한다.

## 근거와 결과

배열 스키마는 JS 객체가 정수 모양 키를 앞으로 재정렬하는 문제와 객체 리터럴의 `__proto__` 가 키가 되지 않는 문제를 피한다. SQL 결과 컬럼의 순서가 후보 순서로 남는다. 필드마다 객체라 라벨·값 타입을 선택 속성으로 더해도 기존 스키마가 유효하다. 키와 메타데이터를 한 객체에 섞는 `{ event: { severity: {} } }` 모양은 `label` 같은 실제 키와 메타데이터가 부딪친다. 라벨·설명은 FE 에서 출처가 확인되지 않았고, 값 타입으로 `COUNT`·`JOIN` 인자를 좁히려면 배열을 품은 중간 객체 키를 어떻게 남길지 함께 정해야 해서 미룬다.

모든 후보가 같은 범위를 바꾸므로 범위를 결과에 하나만 둔다. 엔진이 접두사로 거르므로 monaco 가 아닌 소비자도 같은 후보를 얻는다. 키 입력마다 부르는 함수라 입력 한도 초과는 semantic tokens 제공자처럼 빈 결과로 처리한다.

구간 전체를 바꾸면 커서 뒤에 남은 글자가 키 뒤에 붙지 않는다. 닫히지 않은 문자열 토큰은 원문 끝까지 이어지므로 토큰 끝까지 바꾸면 `}` 와 뒤 문서가 지워진다. 그래서 커서까지만 바꾼다. monaco 의 insert/replace 범위를 나누면 기본 insert 모드에서 커서 뒤가 남으므로 범위 하나를 준다.

계산 구간의 하위 키는 컨텍스트 값을 알아야 정해진다. 스키마만 받는 완성은 값을 평가하지 않는다. `::` 앞뒤 공백과 피연산자가 올 수 없는 자리의 경로는 문법 오류이므로 후보를 내지 않고 진단에 맡긴다.

제공자를 `attachZsl` 이 등록하면 언어 전역 제공자가 에디터 수만큼 쌓이고 첫 인자에 `languages` 가 필요하다. alpha.7 의 함수 이름 완성은 스키마 없이도 동작해야 하므로 언어 등록이 제공자를 맡는다. 제공자가 받는 것은 모델이라 스키마를 모델 객체에 묶는다. 같은 URI 로 다시 만든 모델은 다른 객체라 이전 항목이 섞이지 않는다.

`getSchema()` 예외를 삼키면 앱 오류가 빈 후보로 가려진다. 진단 엔진 예외와 같이 monaco 의 격리·보고에 맡긴다.

`ZslMonaco` 에 메서드가 늘어 부분 모의 객체를 쓰는 소비자는 타입을 맞춰야 한다. `wordBasedSuggestions: 'off'` 는 같은 페이지의 다른 monaco 에디터에도 적용되므로 [Monaco Editor 연동](../api-reference/monaco.md) 문서에 적는다.

## 확인 사례

스키마 `[{ name: 'event', fields: [{ name: 'severity' }, { name: '감시설정명' }] }]` 기준이다. `|` 는 커서다.

| 입력 또는 동작                                     | 기대 결과                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `${event::\|`                                      | `severity`, `'감시설정명'`. `span` `[9, 9)`                                          |
| `${event::'감\|`                                   | `'감시설정명'`. `span` `[9, 11)`                                                     |
| `${event::sev\|`                                   | `severity`. `span` `[9, 12)`                                                         |
| `${event::se\|v}`                                  | `severity`. `span` `[9, 12)`, `}` 는 남는다.                                         |
| `${event::'감\|}`                                  | `'감시설정명'`. `span` `[9, 11)`, `}` 는 남는다.                                     |
| `${event::감\|`                                    | `'감시설정명'`. `span` `[9, 10)`                                                     |
| `${event::SEV\|`                                   | `severity`                                                                           |
| `${event::'감시설정명'\|`, `${event::severity::\|` | 후보 없음                                                                            |
| `${eve\|`, `${(event)::\|`, `${event::(k)::\|`     | 후보 없음                                                                            |
| `${event:: sev\|`, `${event ::\|`, `${event:\|:`   | 후보 없음                                                                            |
| `${EXIST(event::\|`, `${x ? event::\| : 1}`        | `event` 의 하위 키                                                                   |
| `${a} 텍\|스트`                                    | 후보 없음                                                                            |
| 키 `it's`, `a\b`, 줄바꿈 든 키, U+0001 든 키       | `'it\'s'`, `'a\\b'`, `'…\n…'` 로 넣고 U+0001 키는 빼며 넣은 원문이 같은 키를 읽는다. |
| 입력 한도를 넘는 원문                              | 원문을 읽지 않고 빈 결과                                                             |
| `getSchema` 가 돌려주는 키를 바꾼 뒤 완성          | 바뀐 키가 후보로 나온다. 제공자 등록은 한 번이다.                                    |
| 서로 다른 모델의 두 에디터에 다른 `getSchema`      | 각 에디터 후보가 자기 스키마를 따른다.                                               |
| 그 모델의 스키마를 맡은 연결의 해제, 모델 교체     | 이전 모델에서 경로 후보가 나오지 않는다. 다른 연결이 맡은 모델의 스키마는 남는다.    |
| 플레이그라운드에서 `${event::` 입력                | 제안 위젯이 열리고 문서 단어 후보가 섞이지 않는다.                                   |

## 관련 로드맵

- [alpha.6 스키마와 경로 완성](../roadmap/0.2.0-alpha/alpha.6.md)
- [alpha.7 함수 이름 완성](../roadmap/0.2.0-alpha/alpha.7.md)
- [ADR 0026 공개 토큰 계약](0026-public-token-contract.md)
- [ADR 0031 monaco 하위 진입점과 언어 등록](0031-monaco-entry-and-language-registration.md)
- [ADR 0033 플레이그라운드의 monaco 통합](0033-playground-monaco-integration.md)
- [ADR 0035 에디터 연결과 진단 마커](0035-editor-diagnostic-markers.md)
