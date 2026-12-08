# 0.2.0-alpha.3 `@rnd2/zsl/monaco` 와 하이라이트

monaco 에디터에 ZSL 언어를 등록하고, 엔진의 토큰 목록으로 템플릿을 하이라이트한다.

| 구성        | 예시                          | 적용 규칙                                                                              |
| ----------- | ----------------------------- | -------------------------------------------------------------------------------------- |
| 하위 진입점 | `@rnd2/zsl/monaco`            | monaco 연결만 담는 ESM 전용 진입점이다. 본체 `@rnd2/zsl` 은 monaco 를 참조하지 않는다. |
| 언어 등록   | `registerZslLanguage(monaco)` | 언어 id `'zsl'` 과 하이라이트 제공자를 등록하고 `IDisposable` 을 돌려준다.             |
| 하이라이트  | `알림: ${event::severity}`    | 텍스트, `${ }` 구분자, 경로, 함수 이름, 리터럴, 연산자, 오류를 구별해 칠한다.          |

```ts
import * as monaco from 'monaco-editor'
import { registerZslLanguage } from '@rnd2/zsl/monaco'

registerZslLanguage(monaco)

monaco.editor.create(container, {
  value: '알림: ${event::severity}',
  language: 'zsl',
  'semanticHighlighting.enabled': true,
})
```

ZSL 을 쓰는 Zenius SIEM FE 는 `monaco-editor` 0.57.0 을 이미 쓴다. 이벤트 메시지 템플릿 입력창은 antd `Textarea` 다.

이 버전에서 정한 것:

- **하위 진입점과 의존성** — `@rnd2/zsl/monaco` 는 ESM 전용(`dist/monaco.mjs`, `dist/monaco.d.mts`)으로 내고 본체 `.` 는 ESM+CJS 를 유지한다. `monaco-editor` 는 선택적 peerDependency(`>=0.57.0 <1.0.0`)이며 개발 의존성은 `0.57.0` 으로 고정한다. 패키지는 `monaco-editor` 를 런타임에 import 하지 않고 `import type` 으로 필요한 멤버만 고른 타입을 받는다. [ADR 0031](../../adr/0031-monaco-entry-and-language-registration.md)
- **등록 API 와 수명** — 언어 id 는 `'zsl'` 고정이다. `registerZslLanguage(monaco, options?: RegisterZslLanguageOptions): IDisposable` (`options?: { readonly zsl?: ZSL | undefined }`) 을 제공한다. `languages.register` 는 `'zsl'` 이 없을 때만 부르고 Monarch 는 `monaco.languages` 마다 한 번 등록한다. 같은 `@rnd2/zsl/monaco` 모듈 인스턴스에서 다시 호출하면 semantic tokens 제공자만 교체한다. 어댑터 모듈이 새 인스턴스로 다시 평가되면 등록이 중복되므로 같은 monaco 에는 한 모듈 인스턴스에서 등록한다. 현재 핸들의 `dispose()` 는 semantic tokens 제공자를 한 번 해제한다. 언어 id 와 Monarch 는 monaco 에 남는다. 모델 길이가 `zsl.maxInputLength` 를 넘으면 빈 semantic tokens 결과를 낸다. [ADR 0031](../../adr/0031-monaco-entry-and-language-registration.md)
- **테마와 활성화** — monaco 0.57 standalone 테마는 테마 정의로 semantic highlighting 을 켤 수 없으므로 앱이 `'semanticHighlighting.enabled': true` 와 테마 `rules` 를 설정한다. 패키지는 테마를 정의·변경하거나 색 프리셋을 내보내지 않고, 문서에 토큰 종류 이름과 테마 `rules` 예제를 둔다. [ADR 0031](../../adr/0031-monaco-entry-and-language-registration.md)
- **토큰 분류와 표시 규칙** — 11종 legend(`text`, `delimiter.zsl`, `variable`, `property`, `function`, `string`, `number`, `keyword`, `operator`, `delimiter`, `invalid`, `tokenModifiers: []`)를 순서 고정으로 쓴다. 경로 키·함수·전용 구문·오류 병합·닫히지 않은 `${` ·여러 줄 분할·Monarch 문자열 상태 규칙은 [ADR 0032](../../adr/0032-highlight-token-classification.md) 를 따른다.

## 구현 범위

패키지·등록 계약은 [ADR 0031](../../adr/0031-monaco-entry-and-language-registration.md), 하이라이트 토큰 분류와 표시 규칙은 [ADR 0032](../../adr/0032-highlight-token-classification.md) 의 결정을 따른다.

- 호출 가능한 이름(등록 함수 `FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE` 와 전용 구문 `EXIST`, `COUNT`, `JOIN`, `CONTAINS`)을 읽는 엔진 내부 공유 모듈(예: `src/callable-names.ts`)을 만든다. 파서와 monaco 어댑터가 같은 원본을 쓰고, 공개 API 는 늘리지 않는다. [내장 함수 등록](../../../src/functions/functions.ts) · [파서](../../../src/parser/parser.ts)
- monaco 구현은 `src/monaco/` 아래에 두고, 공개 진입점은 `src/zsl/monaco.ts` 에 배치해 `registerZslLanguage` 와 매개변수·옵션 타입(`ZslMonaco`, `RegisterZslLanguageOptions`)을 내보낸다. 소스에서는 `monaco-editor` 를 `import type` 으로만 참조한다.
  - `monaco.languages` 키의 `WeakSet` 으로 Monarch 단일 등록을 추적하고, `WeakMap` 으로 현재 semantic tokens 등록을 추적한다. 새 호출은 현재 등록을 먼저 기록하고 이전 semantic tokens 제공자를 해제한 뒤 새 제공자를 등록한다. 동기 알림에서 재등록하면 최신 호출의 제공자만 남긴다. 반환 핸들의 `dispose()` 는 자신이 현재 등록일 때만 semantic tokens 제공자를 해제하며 멱등으로 동작한다.
  - semantic tokens 제공자는 취소 요청(`token.isCancellationRequested`) 시 `null`, `zsl.maxInputLength` 초과(`model.getValueLength() > zsl.maxInputLength`) 시 `{ data: new Uint32Array(0) }` 을 돌려준다. 그 밖에는 `model.getValue()` 를 `tokenize()` 해 [ADR 0032](../../adr/0032-highlight-token-classification.md) 의 규칙으로 분류하고, 이어 붙은 `error` 토큰을 합친 뒤 `model.getPositionAt` 과 `model.getLineMaxColumn` 으로 줄별 조각(`[시작 열, 끝 열)`)을 내어 `Uint32Array` delta 형식으로 인코딩한다. 문서 전체 결과만 내고 `releaseDocumentSemanticTokens` 는 빈 메서드로 둔다.
  - Monarch 토크나이저는 `tokenPostfix: ''` · `defaultToken: ''` 으로 두고 일반 텍스트(`text`), `${` · `}` 경계(`delimiter.zsl`), 홀수·짝수 역슬래시 이스케이프, 표현식 내부의 작은따옴표·큰따옴표 문자열 상태만 처리한다. 표현식 내부 글자는 `''`(기본색)로 낸다.
- `package.json` 의 `exports` 를 `.`(ESM+CJS)과 `./monaco`(`import` 조건만: `dist/monaco.d.mts`, `dist/monaco.mjs`)로 나눈다. `peerDependencies` 에 `"monaco-editor": ">=0.57.0 <1.0.0"`, `peerDependenciesMeta` 에 `"optional": true` 를 추가하고, `devDependencies` 에 `"monaco-editor": "0.57.0"` 을 고정한다. [패키지 설정](../../../package.json)
- `vite.config.ts`(필요 시 CJS/ESM 빌드 분리)에서 본체 `.` 는 `dist/index.mjs` · `dist/index.cjs` · `dist/index.d.mts` · `dist/index.d.cts` 를, 하위 진입점 `./monaco` 는 ESM 전용 `dist/monaco.mjs` · `dist/monaco.d.mts` 만 생성하도록 구성한다. ESM 빌드는 `{ index, monaco }` 다중 진입점으로 본체와 하위 진입점이 같은 `ZSL` 클래스를 공유하게 하고, CJS 빌드와 CJS 선언 생성에서는 monaco 소스를 제외한다. 본체 산출물과 선언에는 `monaco-editor` 참조가 없고, `dist/monaco.mjs` 에도 런타임 `monaco-editor` 참조가 없어야 한다. [빌드 설정](../../../vite.config.ts) · [패키지 진입점](../../../src/zsl/index.ts)
- 공개 API 문서에 `@rnd2/zsl/monaco` 절을 추가하고 API 레퍼런스에 새 페이지(`docs/api-reference/monaco.md`)를 만든다. `'semanticHighlighting.enabled': true` 설정, semantic token 종류(0~10) 표, 테마 `rules` 예제를 포함한다. 새 페이지는 API 레퍼런스 목차, 웹사이트 사이드바, `llms.txt` 에도 추가하고, 검증 가이드의 빌드·패키지 기준에 `./monaco` 산출물과 무참조 확인을 반영한다. [공개 API](../../api.md) · [API 레퍼런스 목차](../../api-reference/index.md) · [사이드바](../../../website/sidebars.ts) · [llms.txt](../../../llms.txt) · [검증 가이드](../../verification.md)
- monaco 인스턴스를 인자로 받으므로 Vitest 에서는 필요한 메서드만 가진 모의 객체와 모의 모델(`getValueLength`, `getValue`, `getPositionAt`, `getLineMaxColumn`)로 등록·교체·해제와 semantic tokens 인코딩·Monarch 규칙을 확인한다. 실제 브라우저 색과 편집기 연결은 [alpha.4](alpha.4.md) 플레이그라운드에서 확인한다.

## 확인 기준

입력은 JavaScript 문자열 리터럴로 적는다. semantic tokens 디코딩 결과의 좌표는 1 기준 `줄:열+길이 종류` 표기다(UTF-16 코드 단위 길이, modifier 비트 `0`).

새 monaco 테스트 파일(예: `tests/zsl.monaco.test.ts`)에 아래 semantic tokens 사례를 `it.each` 표로 두고, 등록·중복 교체·해제, 한도 초과·취소, Monarch 규칙 사례를 함께 둔다. 빌드·패키지 무참조 검증은 별도 검증 테스트나 패키지 확인 절차로 확인한다. [테스트 사례 배치](../../adr/0001-test-case-placement.md)

| 입력 또는 동작                                                                | 기대 결과                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `'${a\n+\n1}'` (및 CRLF `'${a\r\n+\r\n1}'`) 의 semantic tokens                | `1:1+2 delimiter.zsl`, `1:3+1 variable`, `2:1+1 operator`, `3:1+1 number`, `3:2+1 delimiter.zsl`                                                                                                                                                                     |
| `'알림: ${event::severity}'` 의 semantic tokens                               | `1:1+4 text`, `1:5+2 delimiter.zsl`, `1:7+5 variable`, `1:12+2 operator`, `1:14+8 property`, `1:22+1 delimiter.zsl`                                                                                                                                                  |
| `'${FORMAT_NUM(1)} ${UNKNOWN(1)}'` 의 semantic tokens                         | `1:1+2 delimiter.zsl`, `1:3+10 function`, `1:13+1 delimiter`, `1:14+1 number`, `1:15+1 delimiter`, `1:16+1 delimiter.zsl`, `1:17+1 text`, `1:18+2 delimiter.zsl`, `1:20+7 variable`, `1:27+1 delimiter`, `1:28+1 number`, `1:29+1 delimiter`, `1:30+1 delimiter.zsl` |
| `'${EXIST(event::tags)}'` 의 semantic tokens                                  | `1:1+2 delimiter.zsl`, `1:3+5 function`, `1:8+1 delimiter`, `1:9+5 variable`, `1:14+2 operator`, `1:16+4 property`, `1:20+1 delimiter`, `1:21+1 delimiter.zsl`                                                                                                       |
| `'${FORMAT_NUM\n(1)}'` 의 semantic tokens                                     | `1:1+2 delimiter.zsl`, `1:3+10 function`, `2:1+1 delimiter`, `2:2+1 number`, `2:3+1 delimiter`, `2:4+1 delimiter.zsl`                                                                                                                                                |
| `'${event::FORMAT_NUM}'` 의 semantic tokens                                   | `1:1+2 delimiter.zsl`, `1:3+5 variable`, `1:8+2 operator`, `1:10+10 property`, `1:20+1 delimiter.zsl`                                                                                                                                                                |
| `"${event::'감시설정명'}"` 의 semantic tokens                                 | `1:1+2 delimiter.zsl`, `1:3+5 variable`, `1:8+2 operator`, `1:10+7 string`, `1:17+1 delimiter.zsl`                                                                                                                                                                   |
| `'${event::true} ${true}'` 의 semantic tokens                                 | `1:1+2 delimiter.zsl`, `1:3+5 variable`, `1:8+2 operator`, `1:10+4 property`, `1:14+1 delimiter.zsl`, `1:15+1 text`, `1:16+2 delimiter.zsl`, `1:18+4 keyword`, `1:22+1 delimiter.zsl`                                                                                |
| `'${true::a}'` 의 semantic tokens                                             | `1:1+2 delimiter.zsl`, `1:3+4 variable`, `1:7+2 operator`, `1:9+1 property`, `1:10+1 delimiter.zsl`                                                                                                                                                                  |
| `'${event::'` (닫히지 않은 `${`) 의 semantic tokens                           | `1:1+2 invalid`, `1:3+5 variable`, `1:8+2 operator`                                                                                                                                                                                                                  |
| `'${1 @@ @ 2}'` (이어진 오류 토큰) 의 semantic tokens                         | `1:1+2 delimiter.zsl`, `1:3+1 number`, `1:5+2 invalid`, `1:8+1 invalid`, `1:10+1 number`, `1:11+1 delimiter.zsl`                                                                                                                                                     |
| `"${'a\\qb' + 1}"` · `'${14.\u0301}'` · `'${한글}'` 의 semantic tokens        | `'a\qb'` 는 `1:3+6 string`, `14.\u0301` 은 `1:3+4 number`, `한` · `글` 은 `1:3+1 variable` · `1:4+1 variable` (오류 필드가 있어도 원래 분류 색 유지)                                                                                                                 |
| `"${'a\n\nb'}"` (여러 줄 문자열과 빈 줄) 의 semantic tokens                   | `1:1+2 delimiter.zsl`, `1:3+2 string`, `3:1+2 string`, `3:3+1 delimiter.zsl` (빈 2행 생략, `deltaLine = 2`)                                                                                                                                                          |
| `'😀 ${a::b}'` (UTF-16 서로게이트) 의 semantic tokens                         | `1:1+3 text`, `1:4+2 delimiter.zsl`, `1:6+1 variable`, `1:7+2 operator`, `1:9+1 property`, `1:10+1 delimiter.zsl`                                                                                                                                                    |
| Monarch: `'a \\${b}'`, `'\\\\${a}'`, `'\\\\\\${a}'`, `"${'}'} 뒤"`            | `'a \\${b}'` → `1:1+7 text`; `'\\\\${a}'` → `1:1+2 text`, `1:3+2 delimiter.zsl`, `1:5+1 ''`, `1:6+1 delimiter.zsl`; `'\\\\\\${a}'` → `1:1+7 text`; `"${'}'} 뒤"` → `1:1+2 delimiter.zsl`, `1:3+3 ''`, `1:6+1 delimiter.zsl`, `1:7+2 text`                            |
| 같은 `monaco` 에 `registerZslLanguage` 중복 호출 후 각 핸들 `dispose()`       | `languages.register` 와 `setMonarchTokensProvider` 는 각 1회 호출한다. 둘째 호출은 첫 semantic tokens 제공자를 교체한다. 둘째 핸들만 현재 semantic tokens 제공자를 한 번 해제한다. 언어 id 와 Monarch 는 남는다.                                                     |
| `new ZSL({ maxInputLength: 5 })` 후 길이 6(`'${1+2}'`)·길이 5(`'${12}'`)·취소 | 길이 6 모델은 예외 없이 빈 `Uint32Array(0)` 반환, 길이 5 모델은 `1:1+2 delimiter.zsl`, `1:3+2 number`, `1:5+1 delimiter.zsl` 반환, 취소된 요청은 `null` 반환                                                                                                         |
| 본체 진입점(`@rnd2/zsl`)과 하위 진입점 빌드 산출물                            | `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`, `dist/index.d.cts` 와 본체 선언이 참조하는 파일에 `monaco-editor` 참조 없음. `dist/monaco.mjs` 에 런타임 `monaco-editor` 참조 없음. `monaco-editor` 없이 본체 `skipLibCheck: false` 통과                     |
| `npm pack --dry-run`                                                          | `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`, `dist/index.d.cts`, `dist/monaco.mjs`, `dist/monaco.d.mts` 포함. `dist/monaco.cjs` · `dist/monaco.d.cts` 없음                                                                                                |
