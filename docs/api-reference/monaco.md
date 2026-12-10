# Monaco Editor 연동

ESM 진입점 `@rnd2/zsl/monaco`는 Monaco Editor에 ZSL 언어와 토큰·완성·시그니처 제공자를 등록하고, 에디터에 진단 마커와 스키마를 연결한다. 스키마에 없는 경로는 켠 연결에서만 경고로 표시한다. Monaco Editor 0.57.0 이상 1.0.0 미만을 사용한다. `monaco-editor`는 패키지의 선택적 피어 의존성이다.

## `registerZslLanguage()`

```ts
registerZslLanguage(
  monaco: ZslMonaco,
  options?: RegisterZslLanguageOptions,
): IDisposable
```

| 매개변수  | 타입                         | 설명                                                                        |
| --------- | ---------------------------- | --------------------------------------------------------------------------- |
| `monaco`  | `ZslMonaco`                  | 앱이 사용하는 Monaco Editor 객체.                                           |
| `options` | `RegisterZslLanguageOptions` | 토큰을 나누고 완성하고 시그니처를 찾을 `ZSL` 인스턴스를 지정하는 선택 인자. |

`ZslMonaco.languages`에는 `getLanguages`, `register`, `setMonarchTokensProvider`, `registerDocumentSemanticTokensProvider`, `registerCompletionItemProvider`, `registerSignatureHelpProvider`가 필요하다. `monaco-editor`와 `monaco-editor/editor`에서 가져온 네임스페이스를 모두 전달할 수 있다.

`RegisterZslLanguageOptions.zsl`은 선택적인 읽기 전용 `ZSL` 속성이다. 생략하면 등록 시 기본 `ZSL` 인스턴스를 생성한다. `@rnd2/zsl/monaco`는 ESM 전용이므로 이 옵션의 타입은 본체 ESM 진입점(`import { ZSL } from '@rnd2/zsl'`)의 `ZSL`이다. CommonJS(`require`)로 가져온 `ZSL` 인스턴스를 넘기면 TypeScript가 타입 오류(TS2322)를 보고한다. 어댑터와 같은 ESM 진입점에서 `ZSL`을 가져와 넘긴다. 모델 원문이 인스턴스의 `maxInputLength`를 넘으면 semantic tokens 제공자와 완성 제공자는 원문을 읽지 않고 빈 결과를, 시그니처 제공자는 원문을 읽지 않고 `null`을 반환한다. semantic tokens 제공자는 취소된 요청에 `null`을 반환한다. [ZSL 옵션](zsl-options.md)

이 함수는 언어 id `'zsl'`이 없을 때 언어를 등록한다. 같은 `@rnd2/zsl/monaco` 모듈 인스턴스에서 호출할 때 Monarch 토크나이저는 `monaco.languages` 객체마다 한 번 등록하고, 같은 객체에 다시 호출하면 semantic tokens 제공자, 완성 제공자, 시그니처 제공자만 교체한다. 등록 상태는 `@rnd2/zsl/monaco` 모듈 인스턴스 안에 유지되므로 같은 `monaco`에는 한 모듈 인스턴스에서 등록해야 한다. 호출하는 쪽 모듈만 다시 로드되면 교체가 성립하지만, `@rnd2/zsl/monaco` 모듈 자체가 새 인스턴스로 다시 평가되면 이전 등록을 알지 못한다. Monarch는 다시 등록되어 활성 토크나이저는 새 것 하나로 바뀌지만 이전 토크나이저의 설정 구독은 남고, semantic tokens 제공자, 완성 제공자, 시그니처 제공자는 이전 것과 새 것 두 개씩 함께 활성으로 남는다.

반환값은 Monaco의 `IDisposable`이다. 현재 등록의 `dispose()`를 호출하면 semantic tokens 제공자, 완성 제공자, 시그니처 제공자가 해제된다. 언어 id와 Monarch 토크나이저는 Monaco에 남는다. 교체되었거나 이미 해제된 등록의 `dispose()`는 아무 동작도 하지 않는다.

### 완성 제공자

언어 id `'zsl'`의 완성 제공자는 `registerZslLanguage()`에 넘긴 `zsl` 인스턴스의 `complete()`를 부른다. 함수 이름 완성은 언어를 등록하면 사용할 수 있다. 최상위 키와 하위 키를 완성하려면 `attachZsl(monaco, editor, { getSchema })`로 스키마를 연결한다. [완성 레퍼런스](complete.md)

- 모델 길이가 `zsl.maxInputLength`를 넘으면 원문을 읽거나 `getSchema()`를 부르지 않고 빈 결과를 돌려준다.
- 트리거 문자는 `:`, `'`, `"`다. 입력 한도를 검사한 뒤 `:`가 트리거한 요청은 커서 앞 두 글자를 확인한다. 그 두 글자가 `::`가 아니면 모델 전체 원문을 읽거나 `getSchema()`를 부르기 전에 빈 결과를 돌려준다.
- 두 검사에서 빈 결과를 반환하지 않은 요청에서는 모델에 연결된 `getSchema()`를 호출한다. 모델 원문과 `model.getOffsetAt(position)`으로 얻은 오프셋을 `complete()`에 넘긴다. 연결이나 `getSchema`가 없으면 스키마를 생략한다.
- `complete()` 결과의 `span` 양 끝을 `getPositionAt()`으로 바꾼 범위 하나를 모든 항목의 `range`로 쓴다. 범위가 한 줄이 아니면 후보를 내지 않는다.
- 항목의 `label`과 `insertText`는 후보의 `text`를 사용한다. `label`의 codicon 표기는 위젯에 문자 그대로 보이도록 이스케이프한다. 키는 `CompletionItemKind.Property`(`9`), 함수와 전용 구문은 `CompletionItemKind.Function`(`1`)으로 표시한다.
- `text`가 `::`로 끝나는 후보를 고르면 `editor.action.triggerSuggest`가 하위 키 완성을 다시 요청한다. 하위 키가 없으면 ZSL 제공자는 빈 결과를 돌려준다. 위젯을 열지는 Monaco가 다른 제공자의 결과까지 모아 정한다.
- `sortText`는 후보 순서를 0으로 채운 번호다. 퍼지 점수와 단어 거리가 같은 후보 사이에서 엔진 순서가 지켜진다. `filterText`는 `span.start`부터 커서까지의 원문이고, 비어 있으면 `text`다.
- 후보가 있는 결과는 `incomplete: true`다. Monaco가 다시 요청할 때마다 `complete()`가 새 접두사로 다시 거른다. Monaco가 다시 요청하지 않는 입력에서는 위젯이 이전 결과를 Monaco의 퍼지 필터로 다시 거르므로 새 `complete()` 결과와 다를 수 있다.
- `getSchema()`나 `complete()`가 예외를 던지면 제공자는 잡지 않는다. Monaco가 제공자 예외를 격리해 보고하고(취소 예외 제외) 편집은 계속된다.

### 시그니처 제공자

언어 id `'zsl'`의 시그니처 제공자는 `registerZslLanguage()`에 넘긴 `zsl` 인스턴스의 `signatureHelp()`를 부른다. `attachZsl()` 없이 언어를 등록하면 사용할 수 있다. [시그니처 도움말 레퍼런스](signature-help.md)

- 트리거 문자는 `(`와 `,`다. Monaco는 표시할 결과가 있을 때 위젯을 연다. `)`는 위젯이 열려 있거나 도움말 요청이 처리 중일 때만 다시 요청하는 문자(`signatureHelpRetriggerCharacters`)다. 위젯이 열린 동안에는 키보드로 커서를 옮기거나 편집할 때도 다시 요청한다.
- 마우스로 인자 안을 클릭할 때는 열지 않는다. 호출 안에 커서를 두고 수동 명령 `editor.action.triggerParameterHints`(<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd>)로 연다. 마우스로 커서를 옮기면 Monaco가 위젯을 닫는다.
- 모델 길이가 `zsl.maxInputLength`를 넘으면 원문을 읽지 않고 `null`을 돌려준다. 모델 원문과 `model.getOffsetAt(position)`으로 얻은 오프셋을 `signatureHelp()`에 넘기고, 결과가 `undefined`면 `null`을 돌려준다.
- 결과는 시그니처 하나다. `activeSignature`는 `0`, `activeParameter`는 엔진 값이다. 인자 수 이상이면 위젯이 아무 인자도 강조하지 않는다.
- 시그니처 `label`은 `NAME(p1, p2)`이다. 각 인자의 `label`은 시그니처 `label` 안에서 인자 이름이 차지하는 `[start, end)` 오프셋이다. `FORMAT_NUM(number, pattern)`의 `pattern`은 `[19, 26)`이다. 시그니처와 인자의 `documentation`은 설명 평문이다.
- 결과의 `dispose()`는 아무 동작도 하지 않는다.
- `signatureHelp()`가 예외를 던지면 제공자는 잡지 않는다. Monaco가 제공자 예외를 격리해 보고하고(취소 예외 제외) 편집은 계속된다.

## `attachZsl()`

```ts
attachZsl<Model extends ZslMarkerModel>(
  monaco: ZslMarkerMonaco<Model>,
  editor: ZslMarkerEditor<Model>,
  options?: AttachZslOptions,
): IDisposable & { refresh(): void }
```

| 공개 타입                | 필요한 멤버 또는 값                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ZslMarkerMonaco<Model>` | `editor.setModelMarkers`                                                                                                                            |
| `ZslMarkerEditor<Model>` | `getModel`, `onDidChangeModelContent`, `onDidChangeModel`, `onDidDispose`                                                                           |
| `ZslMarkerModel`         | `uri`, `getValue`, `getValueLength`, `getPositionAt`, `validateRange`                                                                               |
| `AttachZslOptions`       | `{ readonly zsl?: ZSL \| undefined; readonly getSchema?: (() => ZslSchema \| undefined) \| undefined; readonly checkPaths?: boolean \| undefined }` |

`getModel()`은 `Model` 또는 `null`을 반환한다. `editor.setModelMarkers()`는 그 `Model`을 받을 수 있어야 한다. `ZslMarkerMonaco`와 `ZslMarkerEditor`의 기본 타입 인자는 `ZslMarkerModel`이다. Monaco 네임스페이스와 실제 에디터를 전달하면 `Model`은 `ITextModel`로 추론된다.

연결은 모델의 언어를 확인하지 않고 모델 원문을 ZSL로 진단한다. `options.zsl`을 생략하면 기본 `ZSL` 인스턴스를 생성한다. 하이라이트와 진단에 같은 입력 한도를 적용하려면 `registerZslLanguage()`와 `attachZsl()`에 같은 `ZSL` 인스턴스를 넘긴다.

연결 직후, 모델 내용이나 모델이 바뀔 때, 반환값의 `refresh()`를 부를 때 동기로 진단한다. 모델 길이가 입력 한도 안이면 `ZSL.diagnose()`를 실행한다. Monaco는 모델 URI와 owner로 마커를 저장한다. 연결은 `uri.toString()`으로 URI를 식별하고 `'zsl'`을 owner로 사용한다. 진단의 `code`와 `message`는 `MarkerSeverity.Error`(`8`)로 표시한다. 진단 범위의 시작과 끝을 `getPositionAt()`으로 바꾼 다음 `validateRange()`로 확정한다. 빈 범위도 그대로 전달한다.

모델 길이가 `zsl.maxInputLength`를 넘으면 원문을 읽거나 `ZSL.diagnose()`를 실행하지 않고 `INPUT_LENGTH_LIMIT_EXCEEDED` 마커 하나를 만든다. 메시지는 `ZSL.diagnose()`와 같고, 진단 범위는 입력 한도부터 모델 끝까지이고, 마커 좌표는 다른 진단과 같이 `validateRange()`가 보정한 결과를 따른다. [ZSL.diagnose()](diagnose.md)

- 모델 없이 연결하면 이벤트만 구독한다. 모델이 바뀌면 이전 모델의 자기 마커를 비우고 새 모델이 있을 때 즉시 진단한다.
- 반환값의 `refresh()`는 편집 없이 현재 모델을 다시 진단해 마커를 갱신한다. 해제되었거나 교체된 연결의 `refresh()`는 아무 동작도 하지 않는다.
- 반환값의 `dispose()`는 구독을 끊고 기억한 모델의 자기 마커를 지운다. 에디터를 해제해도 연결이 자동으로 해제된다. 이미 해제된 핸들을 다시 호출해도 아무 동작도 하지 않는다.
- 같은 에디터에 `attachZsl()`을 다시 호출하면 이전 연결을 해제하고 교체한다. 교체된 핸들의 `dispose()`는 아무 동작도 하지 않는다.
- 한 모델에는 동시에 한 연결만 둔다. 각 `monaco.editor` 객체에서 모델 URI마다 마지막으로 마커를 쓴 연결만 그 마커를 지울 수 있다. 모델을 다른 에디터로 옮기거나 같은 URI로 다시 열 때 이전 연결을 해제해도 새 연결의 마커가 남는다.
- `getSchema()`와 `options.zsl`의 메서드는 진단 중에 에디터, 모델, 연결을 바꾸지 않아야 한다.

`getValue()`나 `diagnose()`에서 예외가 발생하면 연결은 그 모델의 자기 마커를 비운다. 내용 변경이나 모델 교체 중이면 리스너가 같은 예외를 동기로 던지고, `refresh()` 중이면 `refresh()`가 던진다. Monaco는 리스너 예외를 격리해 `onUnexpectedError`에 넘기고, 취소 예외를 제외한 나머지를 오류 처리기에 보고한다. 연결 직후 원문을 읽거나 진단하는 중에 예외가 나면 구독을 해제하고 마커를 정리한 뒤 호출자에게 같은 예외를 던진다.

### 경로 경고

`checkPaths: true`로 연결하면 `diagnose()`의 Error 마커와 함께 [`ZSL.checkPaths()`](check-paths.md)의 진단을 `MarkerSeverity.Warning`(`4`) 마커로 표시한다. 두 마커는 같은 `'zsl'` owner를 쓴다. 기본은 꺼져 있다. 켜는 쪽은 `getSchema()`가 돌려주는 목록이 키 전부라고 선언하는 것이다.

- 진단할 때마다 `getSchema()`를 부르고 그 결과를 `checkPaths()`에 넘긴다. `getSchema`가 없거나 `undefined`를 돌려주면 경고가 없다.
- 스키마가 바뀌면 `refresh()`를 부른다. 부르지 않으면 다음 진단까지 이전 경고가 남는다.
- 모델 길이가 `zsl.maxInputLength`를 넘으면 `getSchema()`와 `checkPaths()`를 부르지 않는다.
- 연결 직후에 `getSchema()`나 `checkPaths()`가 예외를 던지면 구독을 해제하고 호출자에게 같은 예외를 던진다.
- 연결한 뒤의 내용 변경, 모델 변경, `refresh()`에서 `getSchema()`나 `checkPaths()`가 예외를 던지면 Error 마커를 넣고 Warning 마커를 뺀 뒤 같은 예외를 던진다.

```ts
let schema: ZslSchema = [{ name: 'event', fields: [{ name: 'severity' }] }]

const connection = attachZsl(monaco, editor, {
  getSchema: () => schema,
  checkPaths: true,
})

schema = [{ name: 'event', fields: [{ name: 'level' }] }]
connection.refresh()
```

### 에디터별 스키마

`options.getSchema`는 이 연결의 모델에서 쓸 `ZslSchema`를 돌려준다. 완성 제공자는 경로 키 후보를 찾을 때, `checkPaths`를 켠 연결은 진단할 때 이 스키마를 쓴다. 완성 제공자는 입력 한도와 트리거 문자 검사를 통과한 요청마다 `getSchema()`를 호출하므로 스키마가 바뀌어도 다시 연결하지 않는다. 키를 제안할 수 있는 자리에서 스키마의 내용을 검사한다. [스키마 레퍼런스](schema.md)

- 연결은 모델 객체마다 마지막으로 그 모델을 맡은 연결과 그 연결의 `getSchema`를 기억한다. 연결 직후와 모델 교체 때 새 모델을 맡는다. `getSchema` 없이 연결해도 모델을 맡으므로 그 모델에서는 스키마 없이 완성한다.
- 모델 교체, `dispose()`, 에디터 해제, 연결 직후 예외로 정리할 때는 자기가 맡은 모델의 항목만 지운다. 같은 모델을 나중에 맡은 다른 연결의 스키마는 남는다.
- 한 모델을 두 에디터가 보면 마지막으로 그 모델을 맡은 연결의 스키마를 쓴다. 에디터마다 다른 스키마를 쓰려면 모델을 따로 만든다. 같은 URI로 다시 만든 모델은 다른 객체라 이전 연결의 스키마를 쓰지 않는다.

## Semantic token 종류

토큰 종류의 인덱스는 고정이다. modifier 목록은 비어 있고 각 토큰의 modifier 비트는 `0`이다.

| 인덱스 | 이름            | 적용 대상                                           |
| ------ | --------------- | --------------------------------------------------- |
| 0      | `text`          | 템플릿의 일반 텍스트                                |
| 1      | `delimiter.zsl` | 닫힌 표현식 구간의 `${`와 `}`                       |
| 2      | `variable`      | 경로의 첫 구간과 함수·속성으로 분류되지 않은 식별자 |
| 3      | `property`      | `::` 바로 뒤에 붙은 이름 키                         |
| 4      | `function`      | `(`가 뒤따르는 등록 함수와 전용 구문 이름           |
| 5      | `string`        | 문자열 리터럴과 따옴표로 감싼 경로 키               |
| 6      | `number`        | 숫자 리터럴                                         |
| 7      | `keyword`       | 경로 밖의 `true`, `false`, `null`                   |
| 8      | `operator`      | 단항·이항 연산자, `?`, `:`, `::`                    |
| 9      | `delimiter`     | 괄호와 쉼표                                         |
| 10     | `invalid`       | `error` 토큰과 닫히지 않은 표현식 구간의 `${`       |

Monarch 토크나이저는 일반 텍스트와 `${`, `}` 경계를 칠한다. semantic highlighting이 켜져 있으면 semantic tokens가 해당 범위의 Monarch 색을 덮는다.

## 테마 규칙

앱이 에디터 옵션에서 `'semanticHighlighting.enabled': true`를 설정한다. Monaco는 이 옵션을 기본 설정 서비스에만 반영한다. 첫 에디터의 `overrides`로 `configurationService`를 재정의하는 앱은 그 서비스에서 `editor.semanticHighlighting.enabled`를 `true`로 설정해야 한다. 앱의 테마 `rules`에는 위 표의 토큰 이름을 사용한다. `delimiter.zsl`의 점은 토큰 이름에 포함된다.

`monaco-editor/editor` 경량 진입점을 쓰면 문서 semantic tokens 기능을 다른 Monaco API 호출보다 먼저 불러온다(정적 `import` 권장). Monaco standalone 서비스가 처음 초기화될 때 이미 등록된 기능만 활성화된다. 첫 에디터 생성뿐 아니라 `registerZslLanguage(monaco)`, `monaco.editor.defineTheme()`, `monaco.editor.setTheme()` 호출도 그 초기화를 일으킬 수 있다.

```ts
import 'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js'
```

경량 진입점에서 진단 메시지를 표시하려면 대상 에디터를 생성하기 전에 마우스 hover용 `monaco-editor/features/hover/register`와 F8 오류 이동용 `monaco-editor/features/gotoError/register`를 불러온다.

```ts
import 'monaco-editor/features/hover/register'
import 'monaco-editor/features/gotoError/register'
```

경량 진입점에서 완성 위젯을 표시하려면 `monaco-editor/editor/contrib/suggest/browser/suggestController.js`를 semantic tokens 기능과 같이 다른 Monaco API 호출보다 먼저 불러온다. 제안 위젯과 수동 완성(<kbd>Ctrl</kbd>+<kbd>Space</kbd>)을 이 모듈이 등록한다. `monaco-editor/features/suggest/register`는 인라인 완성 제공자만 등록하므로 제안 위젯을 켜지 않는다.

```ts
import 'monaco-editor/editor/contrib/suggest/browser/suggestController.js'
```

경량 진입점에서 시그니처 위젯을 표시하려면 대상 에디터를 생성하기 전에 `monaco-editor/features/parameterHints/register`를 불러온다. 위젯과 수동 명령을 이 모듈이 등록한다.

```ts
import 'monaco-editor/features/parameterHints/register'
```

빠른 제안과 수동 완성에서 ZSL 결과가 비어 있으면 Monaco의 단어 기반 제공자가 문서의 단어를 후보로 낸다. `:`, `'`, `"`가 트리거한 요청은 ZSL 결과가 비어 있어도 단어 기반 제공자를 부르지 않는다. ZSL 완성 후보만 보이려면 에디터 옵션에 `wordBasedSuggestions: 'off'`를 둔다. 이 옵션은 전역 에디터 설정이라 같은 페이지의 다른 Monaco 에디터에도 적용된다.

```ts
monaco.editor.defineTheme('zsl-light', {
  base: 'vs',
  inherit: true,
  colors: {},
  rules: [
    { token: 'delimiter.zsl', foreground: '805500' },
    { token: 'property', foreground: '175F70' },
    { token: 'function', foreground: '553080' },
    { token: 'invalid', foreground: 'B91C1C' },
  ],
})

monaco.editor.create(container, {
  value: '알림: ${event::severity}',
  language: 'zsl',
  theme: 'zsl-light',
  'semanticHighlighting.enabled': true,
  wordBasedSuggestions: 'off',
})
```

보통 첫 에디터를 생성하기 전에 ZSL 언어를 등록한다. Monaco는 standalone 서비스를 처음 초기화할 때만 `monaco.editor.create(container, options, overrides)`의 서비스 재정의(`overrides`)를 적용하고, `registerZslLanguage(monaco)`, `defineTheme()`, `setTheme()`도 그 초기화를 일으킬 수 있다. 서비스 재정의를 쓰는 앱은 다음 순서를 쓴다. 경량 진입점이면 semantic tokens 기능과 `suggestController.js`를 먼저 불러온다. `create(container, options, overrides)`로 첫 에디터를 만든다. 그 뒤에 테마를 정의·적용하고 `registerZslLanguage(monaco)`를 호출한 다음 모델 언어를 `'zsl'`로 설정한다. [공개 API 가이드](../api.md#rnd2zslmonaco)
