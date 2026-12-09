# 0.2.0-alpha.4 플레이그라운드의 monaco

웹사이트 플레이그라운드의 ZSL 입력창을 monaco 와 `@rnd2/zsl/monaco` 로 바꿔, 이후 버전의 에디터 기능을 실제 에디터에서 확인한다.

| 구성          | 적용 규칙                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| ZSL 입력창    | `monaco-editor/editor` 경량 진입점과 `registerZslLanguage` 로 등록한 `'zsl'` 언어를 쓴다.                                       |
| 컨텍스트 입력 | 기존 JSON `textarea` 입력창(`CodeEditor`)을 유지한다.                                                                           |
| 서버 렌더링   | 첫 페이지의 서버 번들에 monaco 와 `@rnd2/zsl/monaco` 가 들어가지 않는다. 서버 HTML 과 로딩 중에는 읽기 전용 `pre` 를 보여 준다. |
| 로드 실패     | monaco 청크 로드가 실패하면 패널 오류 경계가 읽기 전용 `pre` 와 안내 문구를 보여 주고 나머지 페이지를 유지한다.                 |

플레이그라운드는 저장소 안의 유일한 monaco 사용처다. 웹사이트는 `monaco-editor` `0.57.0` 을 고정해 쓴다.

이 버전에서 정한 것:

- **컴포넌트 구조** — `website/src/playground/ZslEditor.tsx` 가 서버·브라우저 공통 패널(`h2` + `aria-labelledby`), 읽기 전용 `pre`, `BrowserOnly` + `Suspense` + `React.lazy`, 작은 오류 경계, 선택 핸들 `selectRange(start, end)` 를 맡는다. `website/src/playground/ZslMonacoEditor.tsx` 가 브라우저 전용으로 monaco 기능 import, worker, 테마, `registerZslLanguage`, 에디터 생성·값 동기화·해제를 맡는다. [입력창](../../../website/src/playground/CodeEditor.tsx)은 컨텍스트 JSON 입력 전용 `textarea` 로 남긴다. [ADR 0033](../../adr/0033-playground-monaco-integration.md)
- **진입점과 서버 번들 제외** — `monaco-editor/editor` 와 alpha.4 에 필요한 공개 기능 경로 `monaco-editor/features/<이름>/register`, 그리고 `monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js` 를 브라우저 전용 모듈 최상단에서 정적 `import` 한다. 이후 버전(alpha.5 hover·gotoError, alpha.6~7 suggest, alpha.8 parameterHints)은 필요한 기능 import 를 각 버전에서 더한다. Docusaurus 로컬 플러그인의 `configureWebpack(_, isServer)` 가 서버 빌드에서만 `ZslMonacoEditor` 를 `false` 로 alias 해 서버 번들의 monaco·어댑터 모듈을 0개로 둔다. [ADR 0033](../../adr/0033-playground-monaco-integration.md)
- **로딩 중 표시와 로드 실패** — 서버 렌더링 HTML 과 청크 대기 중에는 에디터와 같은 높이·글꼴·줄 번호의 읽기 전용 `pre` 가 현재 값을 보여 주고 `aria-busy` 를 둔다. 청크 로드가 실패하면 패널 내부의 오류 경계가 읽기 전용 `pre` 를 유지하고 `"에디터를 불러오지 못했습니다"` 를 보여 준다. 실패 시 템플릿 편집은 할 수 없으며 나머지 페이지(샘플, 컨텍스트, 결과)는 그대로 동작한다. [ADR 0033](../../adr/0033-playground-monaco-integration.md)
- **높이, Tab 키, 접근성** — 기본 높이는 `7.75rem`(첫 샘플 4줄이 스크롤 없이 보임), 최소 높이는 `5.5rem`, `resize: vertical`, monaco `automaticLayout: true` 를 쓴다. `tabFocusMode: true` 로 `Tab` 키가 다음 요소로 포커스를 옮기게 한다. monaco 가 입력 요소를 직접 만들어 `<label htmlFor>` 를 연결할 수 없으므로 `h2` + `aria-labelledby` + monaco `ariaLabel` 을 쓴다. 화면 읽기 프로그램이 원문 전체를 읽도록 `accessibilitySupport: 'on'` 을 켜고 `accessibilityPageSize` 를 monaco 최댓값으로 두어 접근성 값이 줄 단위로 생략되지 않게 하며, `editContext: false` 로 Chromium 에서도 `textarea` 입력을 쓴다(EditContext 입력은 접근성 값을 잘라 보조 입력의 선택 위치가 원문과 어긋나고, 포커스 밖에서 값을 갱신하지 않는다). [ADR 0033](../../adr/0033-playground-monaco-integration.md) · [ADR 0034](../../adr/0034-playground-editor-textarea-input.md)
- **BigInt 거듭제곱 결함 수정** — Docusaurus 클라이언트 Babel 이 `10n ** BigInt(exponent)` 를 `Math.pow(10n, …)` 로 낮춰 배포된 첫 샘플(`FORMAT_NUM`)이 실패하는 결함을 라이브러리 소스에서 고친다. `powerOfTen` 은 BigInt `**` 대신 문자열로 10 의 거듭제곱을 만든다. [ADR 0033](../../adr/0033-playground-monaco-integration.md)
- **확인 방식** — 브라우저 동작은 자동 테스트 없이 사람이 확인한다. 빌드·타입·린트·포맷·Vitest 와 서버 번들 검사는 명령으로 확인한다. [ADR 0033](../../adr/0033-playground-monaco-integration.md)

## 구현 범위

설계 결정은 [ADR 0033](../../adr/0033-playground-monaco-integration.md) 을 따르고, 에디터 입력 방식과 접근성 모드는 [ADR 0034](../../adr/0034-playground-editor-textarea-input.md) 를 따른다.

- `website/src/playground/ZslEditor.tsx` 를 추가한다. 서버에서도 그리는 패널(`h2` + `aria-labelledby`), 읽기 전용 `pre`(에디터와 같은 높이·글꼴·줄 번호, `aria-busy`), `BrowserOnly` + `Suspense` + `React.lazy`, 청크 로드 실패 시 읽기 전용 `pre` 와 `"에디터를 불러오지 못했습니다"` 를 보여 주는 작은 오류 경계, 페이지가 쓰는 선택 핸들 `selectRange(start, end)` 를 구현한다.
- `website/src/playground/ZslMonacoEditor.tsx` 를 추가한다.
  - 모듈 최상단에서 `monaco-editor/editor`, alpha.4 에 필요한 `monaco-editor/features/<이름>/register`, `monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js` 를 정적 `import` 한다. [Monaco Editor 연동](../../api-reference/monaco.md)
  - 편집기 worker 를 `new Worker(new URL('monaco-editor/editor/editor.worker.js', import.meta.url), { type: 'module' })` 로 설정한다. ZSL 은 언어 worker 를 쓰지 않는다.
  - 모듈 범위에서 한 번 `defineTheme`(`zsl-light` · `zsl-dark`)과 `registerZslLanguage(monaco)` 를 호출한다. `<Layout>` 안의 자식에서 `useColorMode()` 로 색 모드를 읽어 테마를 전환하고, `'semanticHighlighting.enabled': true`, `tabFocusMode: true`, `automaticLayout: true`, `ariaLabel` 을 설정한다.
  - 값 동기화는 모델 값이 다를 때만 `setValue` 를 호출하고 그동안 변경 알림을 무시해 샘플 버튼의 객체 동일성 `aria-pressed` 판정을 유지한다. 변경 콜백은 최신 참조를 쓰고, 언마운트 시 에디터와 모델을 해제한다.
- [첫 페이지](../../../website/src/pages/index.tsx)에서 ZSL 입력창을 `ZslEditor` 로 교체하고, 샘플 선택·평가 결과·AST 보기·오류 항목 클릭 시 범위 선택(`selectRange`) 동작을 유지한다. [샘플](../../../website/src/playground/samples.ts)
- [입력창](../../../website/src/playground/CodeEditor.tsx)을 컨텍스트 JSON 입력 전용 `textarea` 로 정리한다.
- [Docusaurus 설정](../../../website/docusaurus.config.ts)의 로컬 플러그인 `configureWebpack(_, isServer)` 가 서버 빌드에서만 `ZslMonacoEditor` 를 `false` 로 alias 하게 설정한다.
- [스타일](../../../website/src/css/custom.css)에서 ZSL 에디터 래퍼(`height: 7.75rem`, `min-height: 5.5rem`, `resize: vertical`)와 읽기 전용 `pre` 스타일을 맞추고, 기존 `.zsl-editor textarea` 하위 선택자가 Firefox·Safari 의 monaco 내부 `textarea` 에 걸리지 않게 범위를 좁힌다.
- [웹사이트 패키지](../../../website/package.json)에 `monaco-editor` `0.57.0` 의존성을 고정 추가한다.
- [십진수 보조 모듈](../../../src/functions/number-format/decimal.ts)의 `powerOfTen` 에서 BigInt `**` 를 제거하고 문자열로 10 의 거듭제곱을 만든다. 기존 `FORMAT_NUM` Vitest 사례로 동작 동일성을 확인한다.

## 범위 밖

- Docusaurus 가 lazy 청크의 CSS 도 공용 `styles` 청크로 합쳐 문서 페이지도 monaco CSS 를 받는다(gzip 55.0KiB → 69.9KiB). alpha.4 는 이 CSS 를 분리하지 않는다.
- `attachZsl` · 오류 밑줄 · 호버([alpha.5](alpha.5.md)), 스키마·경로·함수 이름 완성([alpha.6](alpha.6.md) · [alpha.7](alpha.7.md)), 함수 시그니처([alpha.8](alpha.8.md))와 각 버전에서 추가할 monaco 기능 import.
- 컨텍스트 JSON 입력창의 monaco 교체.
- 터치 기기에서 템플릿 에디터 본문을 세로로 밀면 monaco 가 터치 기본 동작을 막아 페이지가 스크롤되지 않는다. 에디터 밖을 밀면 페이지가 스크롤된다. alpha.4 는 monaco 의 터치 처리를 우회하지 않는다.
- Android 에서는 monaco 의 IME 입력 처리가 접근성 값으로 커서 주변 단어만 노출한다. monaco 에 이를 바꿀 옵션이 없어 alpha.4 는 우회하지 않는다.
- 웹사이트의 브라우저 자동 테스트 도입.

## 확인 기준

### 자동 확인

| 입력 또는 동작                                                                              | 기대 결과                                                                                             |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run typecheck`, `npm run lint`, `npm run format:check` 및 `FORMAT_NUM` Vitest 사례     | 타입·린트·포맷과 기존 `FORMAT_NUM` 사례가 모두 통과한다.                                              |
| `npm run build` 후 `npm --prefix website run typecheck` 및 `npm --prefix website run build` | 웹사이트 타입 검사와 정적 빌드가 오류 없이 끝난다. 클라이언트 산출물에 `Math.pow(10n` 이 없다.        |
| 웹사이트 서버 번들 검사                                                                     | 서버 번들에 `monaco-editor` 와 `@rnd2/zsl/monaco` 모듈이 0개다. 정적 HTML 에 읽기 전용 `pre` 가 있다. |

### 사람 확인

브라우저 동작은 자동 테스트 없이 사람이 확인한다.

| 입력 또는 동작                                         | 기대 결과                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 브라우저에서 첫 페이지 로드 (`서비스 알림` 샘플)       | 같은 높이의 monaco 에디터가 표시되고, `FORMAT_NUM` 이 `function` 색, `severity` 가 `property` 색으로 칠해진다. |
| 첫 샘플의 `severity` 를 `6` → `5` 로 변경              | 실행 결과의 심각도가 `위험` → `주의` 로 바뀐다.                                                                |
| 샘플 선택                                              | ZSL 입력창에 샘플 템플릿이 하이라이트되고 결과가 갱신되며, 선택한 샘플 버튼의 `aria-pressed` 가 유지된다.      |
| 컨텍스트 JSON 편집 후 ZSL 입력창 편집                  | ZSL 입력 변경에 따라 결과가 갱신되고, 먼저 바꾼 컨텍스트 편집 내용이 유지된다.                                 |
| 오류 항목 클릭                                         | 에디터에서 해당 오류 범위가 선택되고 포커스가 옮겨진다.                                                        |
| 다크·라이트 모드 전환                                  | ZSL 에디터 테마가 `zsl-dark` · `zsl-light` 로 바뀐다.                                                          |
| ZSL 입력창에서 `Tab` 키 입력                           | 탭 문자를 입력하지 않고 다음 입력 요소로 포커스가 이동한다.                                                    |
| `ZSL_BASE_URL` 로 빌드한 사이트에서 편집기 worker 요청 | 하위 경로에서 편집기 worker 요청이 HTTP 200 으로 성공한다.                                                     |
