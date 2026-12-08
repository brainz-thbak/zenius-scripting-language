# 0033 플레이그라운드의 monaco 통합

## 배경

웹사이트 플레이그라운드는 저장소 안의 유일한 `monaco-editor` 사용처다. Docusaurus 3 정적 사이트의 [첫 페이지](../../website/src/pages/index.tsx)로 서버 렌더링되며, 기존에는 ZSL 템플릿 입력창과 컨텍스트 JSON 입력창이 모두 `textarea` 기반 [입력창](../../website/src/playground/CodeEditor.tsx)을 사용했다. [alpha.4 로드맵](../roadmap/0.2.0-alpha/alpha.4.md) · [ADR 0031](0031-monaco-entry-and-language-registration.md) · [ADR 0032](0032-highlight-token-classification.md)

Docusaurus 3 과 `monaco-editor` 0.57.0 을 조합해 확인한 제약은 다음과 같다.

- Docusaurus 서버 Babel preset 은 동적 `import()` 를 `babel-plugin-dynamic-import-node` 로 변환한다. `<BrowserOnly>` 와 `React.lazy` 만으로는 서버 렌더링 실행만 피할 뿐 서버 번들 그래프에 monaco 모듈이 그대로 포함된다(서버 JS 약 10.8MB).
- `monaco-editor` 0.57.0 전체 진입점은 ZSL 이 쓰지 않는 언어와 worker 까지 싣는다. 첫 페이지 monaco JS 는 경량 진입점 688KiB, `features/register.all` 1,010KiB, 전체 진입점 1,045KiB(gzip, 전체 사이트 JS 3.2MB, 빌드 메모리 약 4GiB)다. 한편 경량 진입점 `monaco-editor/editor` 의 `features/semanticTokens/register` 와 `features/register.all` 은 viewport semantic tokens 만 등록해 문서 semantic tokens 가 빠진다. [Monaco Editor 연동](../api-reference/monaco.md)
- `monaco-editor` 0.57.0 의 공개 worker 경로는 `monaco-editor/editor/editor.worker.js` 다. `monaco-editor/esm/vs/editor/editor.worker.js` 는 패키지 `exports` 매핑 때문에 빌드에 실패한다.
- Chromium 의 `monaco-editor` 0.57.0 은 `<textarea>` 대신 EditContext `<div>` 를 입력 요소로 생성해 `<label htmlFor>` 가 연결되지 않는다.
- Docusaurus 의 `ColorModeProvider` 는 `<Layout>` 안에 있어 페이지 바깥에서는 `useColorMode()` 를 호출할 수 없다.
- Docusaurus 클라이언트 Babel 이 [십진수 보조 모듈](../../src/functions/number-format/decimal.ts)의 `10n ** BigInt(exponent)` 를 `Math.pow(10n, …)` 로 낮춰, 배포된 플레이그라운드의 첫 샘플(`FORMAT_NUM`)이 브라우저에서 `Cannot convert a BigInt value to a number` 오류를 낸다.
- Docusaurus 는 동적 청크의 CSS 도 공용 `styles` 청크로 합쳐 문서 페이지도 monaco CSS 를 받는다(gzip 55.0KiB → 69.9KiB).

## 결정

### 컴포넌트 구조

- ZSL 템플릿 입력창을 새 컴포넌트 두 개로 나눈다.
  - `website/src/playground/ZslEditor.tsx` 는 서버와 브라우저 모두에서 그린다. 패널 제목(`h2` + `aria-labelledby`), 읽기 전용 대체 표시, `BrowserOnly` + `Suspense` + `React.lazy`, 패널 내부의 작은 오류 경계, 페이지가 오류 항목 클릭 시 호출하는 선택 핸들 `selectRange(start, end)` 를 맡는다.
  - `website/src/playground/ZslMonacoEditor.tsx` 는 브라우저 전용 모듈이다. monaco 기능 import, worker 설정, 테마 정의·적용, `registerZslLanguage`, 에디터 생성·값 동기화·해제를 맡는다.
- 기존 [입력창](../../website/src/playground/CodeEditor.tsx)은 컨텍스트 JSON 입력 전용 `textarea` 로 남긴다.

### 진입점과 의존성

- [웹사이트 패키지](../../website/package.json)의 `monaco-editor` 의존성은 `0.57.0` 으로 고정한다.
- `ZslMonacoEditor.tsx` 최상단에서 `monaco-editor/editor` 경량 진입점과 alpha.4 에 필요한 공개 기능 경로 `monaco-editor/features/<이름>/register`, 그리고 `monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js` 를 정적 `import` 한다. 모든 기능 import 는 `defineTheme`, `registerZslLanguage`, `editor.create` 보다 먼저 평가한다. [ADR 0031](0031-monaco-entry-and-language-registration.md)
- 이후 버전(alpha.5 의 hover, alpha.6~7 의 suggest, alpha.8 의 parameterHints)은 필요한 기능 import 를 각 버전에서 더한다.

### 서버 렌더링 분리

- `ZslEditor.tsx` 가 `BrowserOnly` 와 `React.lazy` 로 `ZslMonacoEditor` 를 불러온다.
- [Docusaurus 설정](../../website/docusaurus.config.ts)의 로컬 플러그인 `configureWebpack(_, isServer)` 가 서버 빌드(`isServer === true`)에서만 `ZslMonacoEditor` 를 `false` 로 alias 한다. 서버 번들에는 `monaco-editor` 와 `@rnd2/zsl/monaco` 모듈이 하나도 들어가지 않는다.

### 로딩 중 표시와 로드 실패

- 서버 렌더링 HTML 과 monaco 청크 대기 중에는 에디터와 같은 높이·글꼴·줄 번호를 가진 읽기 전용 `pre` 가 현재 템플릿 값을 보여 주고 `aria-busy` 를 둔다.
- monaco 청크 로드가 실패하면 `ZslEditor.tsx` 안의 작은 오류 경계가 이를 잡아 읽기 전용 `pre` 를 유지하고 `"에디터를 불러오지 못했습니다"` 를 보여 준다. 나머지 페이지(샘플 선택, 컨텍스트 입력, 실행 결과, AST)는 그대로 동작한다. 실패 시 템플릿 편집과 오류 항목 클릭 선택은 할 수 없다.

### 높이, Tab 키, 접근성, 스타일

- 에디터 래퍼의 기본 높이는 `7.75rem`(첫 샘플 4줄이 스크롤 없이 보임), 최소 높이는 `5.5rem` 으로 두고 `resize: vertical` 과 monaco `automaticLayout: true` 를 조합한다. 로딩 중 `pre` 도 같은 높이를 쓴다.
- 에디터 옵션에 `tabFocusMode: true` 를 설정해 기존 `textarea` 와 같이 `Tab` 키가 다음 입력 요소로 포커스를 옮기게 한다.
- `<label htmlFor>` 대신 `h2` + `aria-labelledby` 와 monaco `ariaLabel` 로 입력창 이름을 연결한다.
- [스타일](../../website/src/css/custom.css)에서 기존 `.zsl-editor textarea` 하위 선택자가 Firefox·Safari 의 monaco 내부 `textarea` 에 걸리지 않도록 플레이그라운드 자신의 `textarea` 로 선택자 범위를 좁힌다.

### 초기화, worker, 테마, 값 동기화

- 편집기 worker 는 `new Worker(new URL('monaco-editor/editor/editor.worker.js', import.meta.url), { type: 'module' })` 로 설정한다. ZSL 은 언어 worker 를 쓰지 않는다.
- `registerZslLanguage` 와 `defineTheme` 은 `ZslMonacoEditor.tsx` 모듈 범위에서 한 번 호출한다.
- 색 모드는 `<Layout>` 안의 자식에서 `useColorMode()` 로 읽어 `zsl-light` · `zsl-dark` 테마를 전환한다.
- 외부 `value` 반영은 모델 값이 다를 때만 `setValue` 를 호출하고 그동안 변경 알림을 무시한다. 샘플 버튼의 `aria-pressed` 는 입력 객체 동일성으로 판정하므로 동기화 중 변경 콜백이 호출되지 않게 막는다. 변경 콜백은 최신 참조를 써서 컨텍스트 편집이 유실되지 않게 한다.
- 언마운트 시 에디터와 모델을 해제한다.

### BigInt 거듭제곱 제거

- 라이브러리 소스에서 BigInt 거듭제곱 연산자(`**`)를 쓰지 않는다. [십진수 보조 모듈](../../src/functions/number-format/decimal.ts)의 `powerOfTen` 은 문자열로 10 의 거듭제곱을 만든다(``BigInt(`1${'0'.repeat(exponent)}`)``). 기존 `FORMAT_NUM` Vitest 사례로 동작 동일성을 확인한다.

### 확인 방식과 범위 밖

- 웹사이트에는 브라우저 자동 테스트를 추가하지 않는다. 빌드·타입·린트·포맷, `FORMAT_NUM` Vitest, 서버 번들 모듈 검사는 명령으로 확인하고, 브라우저 동작은 사람이 확인한다.
- Docusaurus 가 공용 `styles` 청크에 monaco CSS 를 합쳐 문서 페이지에도 전달하는 점(gzip 55.0KiB → 69.9KiB)은 alpha.4 에서 분리하지 않고 [alpha.4 로드맵](../roadmap/0.2.0-alpha/alpha.4.md#범위-밖)에 범위 밖 사항으로 기록한다.

## 근거와 결과

전체 `monaco-editor` 진입점을 쓰면 기능 누락 걱정이 없지만 첫 페이지 monaco JS 가 1,045KiB(gzip), 전체 사이트 JS 가 3.2MB, 빌드 메모리가 약 4GiB 까지 늘어난다. `features/register.all` 도 문서 semantic tokens 를 포함하지 않으면서 첫 페이지 전송량을 1,010KiB 로 키운다. 경량 진입점과 필요한 공개 기능 경로, `documentSemanticTokens.js` 를 정적 `import` 하면 첫 페이지 monaco JS 를 약 688KiB 수준으로 줄일 수 있다. 대신 alpha.5~8 에서 hover·suggest·parameterHints 등 필요한 기능을 버전마다 추가하고 실동작을 확인해야 한다.

`BrowserOnly` 와 `React.lazy` 만 쓰면 구현은 더 짧지만, Docusaurus 서버 Babel 의 `babel-plugin-dynamic-import-node` 때문에 monaco 가 서버 번들에 남는다(서버 JS 10.8MB). 서버 전용 Webpack alias 를 더하면 서버 JS 가 약 2.4MB 로 줄고 서버 번들의 monaco·어댑터 모듈 수가 0 이 된다.

로딩 중이나 로드 실패 시 기존 `textarea` 를 대체 입력창으로 쓰는 대안도 검토했다. 로딩 중 `textarea` 를 쓰면 교체 시점에 포커스·커서·IME 입력을 이전해야 하고, 실패 시에도 템플릿용 `textarea` 와 범위 선택 로직을 유지해야 한다. 읽기 전용 `pre` 로 통일하면 레이아웃 흔들림이 없고 `CodeEditor.tsx` 를 JSON 전용으로 단순하게 유지할 수 있다. 대신 청크 로드 실패 시 템플릿 편집과 오류 클릭 선택을 할 수 없음을 받아들인다.

내용에 맞춰 에디터 높이를 자동으로 늘리는 대안은 줄을 추가·삭제할 때마다 아래 컨텍스트 JSON 과 결과 패널이 움직이고 가로 스크롤바 출현 시 높이 재계산 루프를 주의해야 한다. 고정 기본 높이(`7.75rem`) + `resize: vertical` + `automaticLayout: true` 는 첫 샘플 4줄을 스크롤 없이 보여 주면서 기존 `textarea` 와 같은 조작감을 유지한다.

`tabFocusMode: true` 를 에디터 옵션으로 켜면 `Ctrl+M` 으로 탭 입력 모드를 다시 켤 수 없다. 그러나 ZSL 템플릿은 짧은 알림 문구가 대부분이고 기존 `textarea` 도 `Tab` 으로 다음 입력으로 이동했으므로, 키보드 사용자가 에디터 안에 갇히지 않는 쪽을 택한다.

BigInt 거듭제곱 오류를 웹사이트의 `browserslist` 타깃 지정으로 우회하면 플레이그라운드만 고쳐지고, Babel 하위 타깃으로 번들하는 다른 `@rnd2/zsl` 소비자는 같은 `Math.pow(10n, …)` 오류를 그대로 겪는다. 라이브러리 소스에서 BigInt `**` 를 제거하면 모든 소비자의 문제를 한 번에 없애고 기존 `FORMAT_NUM` Vitest 로 회귀를 확인할 수 있다.

Playwright 등 브라우저 자동 테스트를 `website` 에 도입하는 대안도 검토했다. 현재 `website` 에 테스트 인프라가 없어 의존성과 CI 유지 비용이 생긴다. alpha.4 는 빌드·산출물 명령 확인과 명시된 수동 확인 항목으로 검증한다. worker 경로 오류, semantic tokens 미활성, 하이드레이션 뒤 평가 오류처럼 조용히 깨질 수 있는 경로는 `ZSL_BASE_URL` 빌드에서의 worker 200 확인, `FORMAT_NUM`·`severity` 토큰 색 확인, 첫 샘플 `severity` `6` → `5` 변경 확인으로 덮는다.

Docusaurus 기본 `styles` 청크에서 monaco CSS 를 분리하는 작업은 빌드 설정 복잡도에 비해 문서 페이지의 증가분(gzip 약 14.9KiB)이 작아 alpha.4 범위 밖으로 남긴다.

## 확인 사례

| 입력 또는 동작                                                       | 기대 결과                                                                                       |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 웹사이트 빌드 후 서버 번들 검사                                      | 서버 번들에 `monaco-editor` 와 `@rnd2/zsl/monaco` 모듈이 0개다.                                 |
| 기존 `FORMAT_NUM` Vitest 와 웹사이트 클라이언트 산출물 검사          | `FORMAT_NUM` 사례가 모두 통과하고, 클라이언트 산출물에 `Math.pow(10n` 이 없다.                  |
| 첫 페이지 로드 후 `서비스 알림` 샘플 표시                            | `FORMAT_NUM` 이 `function` 색, `severity` 가 `property` 색으로 칠해진다.                        |
| 첫 샘플의 `severity` 를 `6` → `5` 로 변경                            | 실행 결과의 심각도가 `위험` → `주의` 로 바뀐다.                                                 |
| 샘플 선택, 컨텍스트 편집 뒤 템플릿 편집, 오류 항목 클릭              | 선택한 샘플의 `aria-pressed` 유지, 컨텍스트 편집 유지, 오류 범위 선택과 포커스 이동이 동작한다. |
| 다크·라이트 전환, `Tab` 키 입력, `ZSL_BASE_URL` 빌드에서 worker 확인 | 테마가 전환되고, `Tab` 으로 다음 입력으로 이동하며, 하위 경로 worker 요청이 200 으로 성공한다.  |

## 관련 로드맵

- [alpha.4 플레이그라운드의 monaco](../roadmap/0.2.0-alpha/alpha.4.md)
- [alpha.5 오류 밑줄](../roadmap/0.2.0-alpha/alpha.5.md)
- [alpha.6 스키마와 경로 완성](../roadmap/0.2.0-alpha/alpha.6.md)
- [alpha.7 함수 이름 완성](../roadmap/0.2.0-alpha/alpha.7.md)
- [alpha.8 함수 시그니처](../roadmap/0.2.0-alpha/alpha.8.md)
- [ADR 0031 monaco 하위 진입점과 언어 등록](0031-monaco-entry-and-language-registration.md)
- [ADR 0032 하이라이트 토큰 분류와 표시 규칙](0032-highlight-token-classification.md)
