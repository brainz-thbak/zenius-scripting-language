# 0031 monaco 하위 진입점과 언어 등록

## 배경

`@rnd2/zsl/monaco` 는 앱이 이미 사용 중인 `monaco-editor` 에 ZSL 언어와 하이라이트 제공자를 등록한다. 본체 진입점 `@rnd2/zsl` 은 브라우저(ESM)와 Node.js 24 이상(ESM·CommonJS)을 지원하며 에디터에 의존하지 않는다. [공개 API](../api.md) · [alpha.3 로드맵](../roadmap/0.2.0-alpha/alpha.3.md)

`monaco-editor` 0.57.0 의 실제 선언과 구현을 확인한 결과, 배포와 등록 계약에 다음 제약이 있다.

- `monaco-editor` 는 브라우저 ESM 전용이다. `package.json` 의 `require` 경로조차 0.53.0 에서 사용 중단된 AMD 빌드를 가리킨다.
- `monaco-editor` 0.56 이상에는 `lsp`, `css`, `html`, `json`, `typescript` 를 제외한 트리셰이킹 진입점 `monaco-editor/editor` 가 있다. 전체 네임스페이스 타입을 인자로 받으면 이 진입점을 넘길 수 없다.
- `monaco.languages.register` 는 `void` 를 반환하고 내부 배열에 언어를 무조건 추가하므로 중복 호출 시 언어 목록이 중복 쌓이고 등록한 id 는 해제할 수 없다. 반대로 `registerDocumentSemanticTokensProvider` 는 해제 없이 다시 부르면 제공자가 누적되어 편집마다 중복 실행된다.
- standalone 테마 선언 `IStandaloneThemeData` 에는 `semanticHighlighting` 속성이 없고, `StandaloneTheme` 생성자가 이를 `false` 로 고정한다. 테마 정의만으로는 semantic highlighting 을 켤 수 없으며 에디터 옵션 `'semanticHighlighting.enabled': true` 가 필요하다. 또한 `defineTheme` · `setTheme` 은 monaco 인스턴스 전역에 적용된다.
- Monaco standalone 서비스는 처음 초기화될 때 한 번만 `monaco.editor.create(container, options, overrides)` 의 서비스 재정의를 받고, 그 시점에 이미 등록된 에디터 기능만 활성화한다. `registerZslLanguage(monaco)` 내부의 `setMonarchTokensProvider` 호출과 앱의 `defineTheme()` · `setTheme()` 호출도 standalone 서비스 초기화를 일으킬 수 있다.

## 결정

### 하위 진입점과 패키지 의존성

- `@rnd2/zsl/monaco` 는 ESM 전용으로 배포한다. 산출물은 `dist/monaco.mjs` 와 `dist/monaco.d.mts` 뿐이며 `dist/monaco.cjs` · `dist/monaco.d.cts` 는 생성하지 않는다. `package.json` 의 `exports["./monaco"]` 에는 `import` 조건만 둔다. 본체 `.` 는 지금처럼 ESM 과 CommonJS 를 모두 제공한다. [패키지 설정](../../package.json)
- `monaco-editor` 는 선택적 `peerDependencies` 로 두고 버전 범위는 `">=0.57.0 <1.0.0"` 으로 지정한다(`peerDependenciesMeta["monaco-editor"].optional = true`). 개발·빌드용 `devDependencies` 의 `monaco-editor` 는 `0.57.0` 으로 고정한다.
- 패키지는 `monaco-editor` 를 런타임에 `import` 하지 않는다. 소스에서는 `import type` 으로 타입만 참조하고, 호출자가 자신의 monaco 객체를 인자로 넘긴다. 본체 진입점 산출물(`dist/index.mjs`, `dist/index.cjs`)과 본체 선언(`dist/index.d.mts`, `dist/index.d.cts` 및 본체 선언이 참조하는 내부 선언)에는 `monaco-editor` 참조가 없어야 한다. `dist/monaco.mjs` 에도 런타임 `monaco-editor` import 가 없어야 한다.

### 언어 등록 API 와 입력 한도

- 언어 id 는 `'zsl'` 로 고정한다.
- 공개 진입점 `@rnd2/zsl/monaco` 는 다음 등록 함수와 그 매개변수·옵션 타입을 내보낸다.

```ts
import type { IDisposable, languages } from 'monaco-editor'
import type { ZSL } from './zsl.js'

export interface ZslMonaco {
  readonly languages: Pick<
    typeof languages,
    | 'getLanguages'
    | 'register'
    | 'setMonarchTokensProvider'
    | 'registerDocumentSemanticTokensProvider'
  >
}

export interface RegisterZslLanguageOptions {
  readonly zsl?: ZSL | undefined
}

export function registerZslLanguage(
  monaco: ZslMonaco,
  options?: RegisterZslLanguageOptions,
): IDisposable
```

- `options?.zsl` 을 생략하면 등록 시 `new ZSL()` 하나를 만들어 사용한다(기본 `maxInputLength` 는 16,384 UTF-16 코드 단위).
- semantic tokens 제공자는 `token.isCancellationRequested` 가 `true` 이면 `null` 을 돌려준다.
- `zsl.maxInputLength` 가 설정되어 있고 모델 원문 길이(`model.getValueLength()`)가 한도를 넘으면 `tokenize()` 를 호출하지 않고 빈 결과 `{ data: new Uint32Array(0) }` 를 돌려준다. 예외를 던지지 않으며, 모델 길이가 한도 이하로 줄면 다음 요청에서 정상 계산한다.

### 중복 호출과 해제 수명

- 활성 등록과 Monarch 등록 여부는 `@rnd2/zsl/monaco` 모듈 인스턴스 내부의 `WeakMap` · `WeakSet` 으로 추적하며, 키는 `monaco.languages` 객체다. 단일 등록과 제공자 교체 계약은 같은 `monaco` 객체에 한 모듈 인스턴스에서 등록할 때 성립한다. 호출하는 쪽 모듈만 다시 로드되는 HMR 에서는 교체가 성립하지만, `@rnd2/zsl/monaco` 모듈 자체가 새 인스턴스로 다시 평가되면 이전 등록을 알지 못한다. Monarch 는 다시 등록되어 활성 토크나이저는 새 것 하나로 바뀌지만 이전 토크나이저의 설정 구독은 남고, semantic tokens 제공자는 이전 것과 새 것 두 개가 함께 활성으로 남는다.
- `getLanguages()` 에 `'zsl'` 이 없으면 언어 id 를 등록한다. Monarch 토크나이저는 `monaco.languages` 객체마다 한 번 등록한다. 언어 id 와 Monarch 토크나이저는 monaco 에 남는다.
- `registerZslLanguage(monaco, options?)` 는 새 등록을 현재 등록으로 먼저 기록한다. 이전 semantic tokens 제공자를 해제하고 새 제공자를 연결한다. 동기 알림에서 재등록하면 가장 최근 호출이 현재 등록을 소유한다. 이미 교체된 호출의 제공자 핸들이 나중에 도착하면 즉시 해제한다.
- 반환된 `IDisposable` 의 `dispose()` 는 자신이 현재 등록일 때만 semantic tokens 제공자를 해제하고 `WeakMap` 항목을 지운다. 이미 교체되었거나 해제된 핸들에서 `dispose()` 를 여러 번 호출해도 아무 일도 하지 않는다.

### 테마와 semantic highlighting 활성화

- semantic highlighting 활성화와 토큰 색 지정은 앱이 맡는다. 앱은 에디터 생성 또는 옵션 갱신에서 `'semanticHighlighting.enabled': true` 를 설정하고, 필요하면 테마 `rules` 에 토큰 종류별 색을 지정한다.
- Monaco 0.57.0 은 에디터 옵션 `'semanticHighlighting.enabled'` 를 기본 `StandaloneConfigurationService` 에만 반영한다. 문서 semantic tokens 기능은 활성화 여부를 현재 설정 서비스의 `editor.semanticHighlighting.enabled` 에서 읽으므로, `configurationService` 를 재정의하는 앱은 그 서비스에서 이 값을 `true` 로 설정한다.
- `monaco-editor/editor` 경량 진입점을 쓰면 문서 semantic tokens 기능을 다른 Monaco API 호출보다 먼저 불러온다(정적 `import` 권장). 첫 에디터 생성, `registerZslLanguage(monaco)`, `defineTheme()`, `setTheme()` 이 Monaco standalone 서비스 초기화를 일으킬 수 있으므로, 그 뒤에 기능을 동적으로 불러오면 semantic tokens 기능이 활성화되지 않는다. 서비스 재정의를 쓰는 앱은 기능을 불러온 뒤 `create(container, options, overrides)` 로 첫 에디터를 만들고, 그 뒤에 테마 정의·적용과 ZSL 등록을 한다.

  ```ts
  import 'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js'
  ```

- 패키지는 `defineTheme` · `setTheme` 으로 테마를 정의하거나 바꾸지 않으며, 색 프리셋 상수도 내보내지 않는다.
- 공개 문서에 `'semanticHighlighting.enabled': true` 설정, semantic token 종류 이름, 테마 `rules` 예제를 적는다.

## 근거와 결과

`@rnd2/zsl/monaco` 를 ESM 과 CommonJS 둘 다 배포하면 기존 다중 포맷 빌드를 그대로 쓸 수 있다. 그러나 `monaco-editor` 자체가 브라우저 ESM 전용이고, 두 형식을 함께 내면 한 환경에서 양쪽이 동시에 로드될 때 등록 추적 `WeakMap` 과 alpha.5·6 에서 추가할 모델별 상태 `WeakMap` 이 모듈 사본마다 갈라진다. ESM 전용으로 두면 상태 분리를 원천적으로 막고 불필요한 CommonJS 산출물도 줄인다. 대신 빌드 설정에서 본체(`es` · `cjs`)와 하위 진입점(`es` 전용)을 분리해야 한다. [빌드 설정](../../vite.config.ts) · [alpha.5 로드맵](../roadmap/0.2.0-alpha/alpha.5.md) · [alpha.6 로드맵](../roadmap/0.2.0-alpha/alpha.6.md)

`monaco-editor` 를 필수 `peerDependencies` 로 두면 본체 `@rnd2/zsl` 만 쓰는 Node.js 환경에도 설치를 요구하게 된다. 범위를 `^0.57.0` 으로 두면 `0.x` 버전 규칙상 `>=0.57.0 <0.58.0` 이 되어 0.58 에서 바로 충돌하고, `0.57.0` 고정은 같은 마이너의 패치도 막는다. 선택적 `peerDependencies` 와 `">=0.57.0 <1.0.0"` 범위는 본체 소비자에 영향을 주지 않으면서 0.57 이상 0.x 패치와 마이너 갱신을 수용한다.

전체 `typeof import('monaco-editor')` 타입을 받으면 `monaco-editor/editor` 트리셰이킹 진입점을 넘길 때 누락된 언어 네임스페이스 때문에 타입 오류가 나고, Vitest 모의 객체에도 강제 형변환이 필요하다. 반대로 `monaco-editor` 타입 참조를 완전히 없애고 구조 타입을 직접 복제하면 alpha.5~8 의 에디터·마커·완성·시그니처 타입을 수동으로 유지해야 한다. `import type` 으로 필요한 멤버만 `Pick` 한 `ZslMonaco` 는 실제 monaco 선언과 동기화되면서 트리셰이킹 진입점과 부분 모의 객체를 모두 수용한다. `monaco-editor` 가 없는 환경에서도 `@rnd2/zsl` 본체만 가져오면 `monaco.d.mts` 를 읽지 않으므로 `skipLibCheck: false` 로 통과한다.

같은 `@rnd2/zsl/monaco` 모듈 인스턴스에서 semantic tokens 제공자를 교체하면 React StrictMode, 호출자 모듈만 다시 로드되는 HMR 또는 다른 `zsl` 옵션으로 다시 등록해도 최신 설정을 적용한다. 어댑터 모듈 자체가 새 인스턴스로 다시 평가되면 내부 `WeakMap` · `WeakSet` 도 새로 만들어져 이전 등록을 알지 못하므로, 같은 `monaco` 에는 한 모듈 인스턴스에서 등록해야 한다. monaco 0.57.0 의 `setMonarchTokensProvider` 핸들을 해제하면 레지스트리에서 토크나이저가 사라지지만 인스턴스의 설정 구독은 남는다. Monarch 정의는 등록 옵션과 무관한 고정값이므로 한 번 등록해 재사용한다.

`registerZslLanguage` 를 `void` 반환으로 두면 호출 계약은 작아지지만 테스트와 컴포넌트 정리에서 제공자를 해제할 수 없다. 앱 시작 시 한 번만 부르는 사용처는 반환된 `IDisposable` 을 무시하면 된다. 언어 id 를 옵션으로 열어 두면 alpha.5~8 의 `attachZsl` 등이 같은 id 를 계속 맞춰야 하므로 `'zsl'` 고정으로 단순하게 유지한다.

입력 길이 한도를 넘은 모델에 `tokenize()` 를 그대로 부르면 `ZslInputLengthLimitExceededError` 가 monaco 의 제공자 오류 처리로 빠져나간다. 앞부분만 잘라 읽으면 문자열과 표현식 경계가 어긋난다. 빈 결과를 반환하고 원문이 줄어들면 semantic highlighting 을 복구한다. Monarch 는 별도의 `editor.maxTokenizationLineLength` 한도(기본 20,000 UTF-16 코드 단위)를 적용한다. 한도 이상의 줄은 경계 표시와 상태 전이를 건너뛰므로 이후 줄의 경계에도 영향을 줄 수 있다. [ZSL 구현](../../src/zsl/zsl.ts) · [Monarch 표시 규칙](0032-highlight-token-classification.md#monarch-토크나이저)

`monaco-editor` 0.57.0 의 기본 `vs` · `vs-dark` 테마는 `delimiter.zsl` 전용 규칙이 없을 때 점 표기 접두사 `delimiter` 의 색을 적용한다. `function`, `property`, `operator` 는 별도 규칙 없이는 기본 글자색을 사용한다. 앱이 토큰 이름과 `rules` 를 사용해 기존 팔레트와 고대비 모드에 맞게 색을 정한다.

`monaco-editor` 0.57.0 의 `monaco-editor/editor` 경량 진입점에서 `registerZslLanguage(monaco)` 를 먼저 호출하고 `documentSemanticTokens.js` 를 동적으로 불러온 뒤 에디터를 생성하면 semantic tokens 제공자가 한 번도 호출되지 않는다. 기능을 먼저 불러온 뒤 등록한 경우에는 제공자가 정상 호출되고 semantic tokens 가 적용된다. `setMonarchTokensProvider` 가 Monaco standalone 서비스를 초기화하면서 그 시점에 등록된 기능만 활성화하기 때문이다. 같은 이유로 `monaco.editor.create(container, options, overrides)` 의 서비스 재정의를 쓰는 앱은 첫 에디터를 먼저 생성하고 `registerZslLanguage(monaco)` 를 호출한 뒤 모델 언어를 `'zsl'` 로 설정할 수 있다.

## 확인 사례

| 입력 또는 동작                                                       | 기대 결과                                                                                                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `registerZslLanguage(monaco)` 최초 호출                              | `languages.register({ id: 'zsl' })`, `setMonarchTokensProvider`, `registerDocumentSemanticTokensProvider` 각 1회 호출, 핸들 반환                             |
| 같은 `monaco` 에 `registerZslLanguage` 두 번 호출 후 각 `dispose()`  | `languages.register` 와 `setMonarchTokensProvider` 는 각 1회 호출한다. 둘째 호출은 첫 semantic tokens 제공자를 교체한다. 둘째 핸들만 현재 제공자를 해제한다. |
| 반환된 핸들의 `dispose()` 를 두 번 호출                              | semantic tokens 제공자가 한 번만 해제된다. 언어 id 와 Monarch 토크나이저는 남으며 이후 호출은 semantic tokens 제공자만 등록한다.                             |
| `new ZSL({ maxInputLength: 5 })` 전달 후 길이 6 모델 · 길이 5 모델   | 길이 6 모델은 예외 없이 빈 `Uint32Array(0)` 반환, 길이 5 모델은 정상 토큰 반환. 취소된 요청은 `null` 반환                                                    |
| `npm run build` 후 본체·하위 진입점 산출물 및 `npm pack --dry-run`   | `dist/index.*` 와 본체 선언 그래프에 `monaco-editor` 참조 없음, `dist/monaco.mjs` 에 런타임 import 없음, `monaco.cjs`/`.d.cts` 없음                          |
| `monaco-editor` 없는 소비자에서 `@rnd2/zsl` 만 `skipLibCheck: false` | TypeScript 오류 없이 통과한다.                                                                                                                               |

## 관련 로드맵

- [alpha.3 `@rnd2/zsl/monaco` 와 하이라이트](../roadmap/0.2.0-alpha/alpha.3.md)
- [alpha.4 플레이그라운드의 monaco](../roadmap/0.2.0-alpha/alpha.4.md)
- [alpha.5 오류 밑줄](../roadmap/0.2.0-alpha/alpha.5.md)
- [alpha.6 스키마와 경로 완성](../roadmap/0.2.0-alpha/alpha.6.md)
- [ADR 0032 하이라이트 토큰 분류와 표시 규칙](0032-highlight-token-classification.md)
