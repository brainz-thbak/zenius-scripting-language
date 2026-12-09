# 0.2.0-alpha.5 오류 밑줄

monaco 에디터의 템플릿에서 alpha.2 의 진단 위치에 밑줄과 메시지를 보여 준다.

| 구성      | 예시                                 | 적용 규칙                                                                      |
| --------- | ------------------------------------ | ------------------------------------------------------------------------------ |
| 연결      | `attachZsl(monaco, editor, options)` | 에디터마다 호출한다. 해제할 `handle` 을 돌려준다. `options` 는 생략할 수 있다. |
| 오류 밑줄 | `${1 +}`                             | 연결 직후와 모델 내용이 바뀔 때마다 진단해 `setModelMarkers` 로 넣는다.        |
| 메시지    | 밑줄에 마우스, `F8`                  | monaco hover 와 오류 이동이 진단 메시지를 보여 준다.                           |
| 해제      | `handle.dispose()`                   | 구독을 끊고 넣은 마커를 지운다. 에디터를 해제하면 연결도 스스로 해제된다.      |

```ts
const handle = attachZsl(monaco, editor, { zsl })
handle.dispose()
```

이 버전에서 정한 것:

- **연결 함수와 타입** — `@rnd2/zsl/monaco` 가 `attachZsl(monaco, editor, options?)` 를 내보낸다. `monaco` 는 `editor.setModelMarkers` 만 요구하는 전용 공개 타입으로 받고 `ZslMonaco` 와 `registerZslLanguage` 는 바꾸지 않는다. `options` 는 `{ readonly zsl?: ZSL | undefined }` 이며 생략하면 기본 `ZSL` 을 쓴다. 마커 심각도는 `MarkerSeverity.Error` 값을 쓰고 어댑터는 `monaco-editor` 를 런타임에 가져오지 않는다. [ADR 0035](../../adr/0035-editor-diagnostic-markers.md#연결-함수)
- **진단 호출 방식** — 내용이 바뀔 때마다 동기로 진단한다. 플레이그라운드에서 여러 줄 16k자 원문의 연결 리스너는 4.1ms 로 한 프레임 안이다. 한 줄에 오류가 수천 개인 최악 원문은 편집당 약 147ms 이고 절반 이상이 monaco 마커 데코레이션이다. 모델 길이가 `maxInputLength` 를 넘으면 원문을 읽지 않고 `INPUT_LENGTH_LIMIT_EXCEEDED` 진단 하나를 마커로 넣는다. 범위는 `getPositionAt` 으로 바꾼 뒤 `validateRange` 로 확정한다. [ADR 0029](../../adr/0029-shared-segment-results-for-compile-and-diagnostics.md#alpha5-가-정할-것) · [ADR 0035](../../adr/0035-editor-diagnostic-markers.md#진단과-마커)
- **엔진 예외** — `getValue()` 나 `diagnose()` 가 예외를 던지면 그 모델의 자기 마커를 비운다. 리스너 안에서는 예외를 그대로 던져 monaco 가 격리·보고(취소 예외 제외)하게 하고, `attachZsl` 호출 중에는 구독을 정리하고 호출자에게 던진다. [ADR 0035](../../adr/0035-editor-diagnostic-markers.md#엔진-예외)
- **수명** — 연결은 현재 모델을 기억하고, 모델 교체·`dispose()`·에디터 해제 때 그 모델의 자기 마커를 비운다. 같은 에디터에 다시 연결하면 이전 연결을 교체한다. 마커 `owner` 는 `'zsl'` 하나이고, 각 `monaco.editor` 객체에서 모델 URI 마다 마지막으로 마커를 쓴 연결만 비운다. 한 모델에는 동시에 한 연결만 둔다. [ADR 0035](../../adr/0035-editor-diagnostic-markers.md#수명)
- **플레이그라운드** — `features/hover/register` 와 `features/gotoError/register` 를 가져오고 `fixedOverflowWidgets: true` 로 hover 가 패널에 잘리지 않게 하며, hover 의 `z-index` 를 고정 내비게이션보다 높인다. [ADR 0035](../../adr/0035-editor-diagnostic-markers.md#플레이그라운드)

## 구현 범위

설계 결정은 [ADR 0035](../../adr/0035-editor-diagnostic-markers.md) 를 따른다.

- `src/monaco/attach-zsl.ts` 에 `attachZsl` 을 구현하고 [monaco 진입점](../../../src/zsl/monaco.ts)에서 함수와 공개 타입을 내보낸다.
  - 연결 즉시 현재 모델을 진단하고 `onDidChangeModelContent`, `onDidChangeModel`, `onDidDispose` 를 구독한다.
  - 진단마다 `severity`, `code`, `message` 와 `getPositionAt` → `validateRange` 로 만든 범위를 마커로 넣는다.
  - `monaco.editor` 객체마다 모델 URI 별 마지막 마커 작성자를 추적한다. 에디터별 현재 연결은 `WeakMap` 으로 기억한다.
- [ZSL 에디터](../../../website/src/playground/ZslMonacoEditor.tsx)에 hover·gotoError 기능 import 와 `fixedOverflowWidgets: true` 를 더하고, 줄바꿈을 LF 로 맞춘 뒤 `attachZsl` 을 연결한다. 정리에서 연결을 해제한 뒤 에디터를 해제한다.
- [스타일](../../../website/src/css/custom.css)에서 ZSL 에디터 안 hover 의 `z-index` 를 고정 내비게이션보다 높인다.
- [Monaco Editor 연동](../../api-reference/monaco.md)과 [공개 API](../../api.md)에 `attachZsl` 계약을 쓰고, 경량 진입점 안내에 마커 메시지용 hover·gotoError import 를 더한다.
- 패키지 버전을 `0.2.0-alpha.5` 로 올린다.

## 범위 밖

- 여러 연결이 한 모델을 동시에 공유하는 경우의 마커 병합.
- 모델 언어 확인. `attachZsl` 한 에디터의 모델은 ZSL 원문으로 본다.
- 진단 지연 실행과 오류 콜백 옵션.
- 경고·정보 수준 마커와 빠른 수정.
- 스키마·경로·함수 이름 완성([alpha.6](alpha.6.md) · [alpha.7](alpha.7.md)), 함수 시그니처([alpha.8](alpha.8.md)).

## 확인 기준

### 자동 확인

`tests/zsl.monaco.test.ts` 의 `attachZsl` 사례가 모의 monaco 객체로 확인한다.

| 입력 또는 동작                                                 | 기대 결과                                                                                             |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `${1 +}` 모델에 연결                                           | 연결 직후 `[5, 5)` 위치(1행 6열 빈 범위)에 `MISSING_OPERAND` 마커가 생긴다.                           |
| `${1 +}` 을 `${1 + 2}` 로 고침                                 | 마커가 사라진다.                                                                                      |
| `${1 +}` 입력 후 `dispose` 두 번                               | 마커가 사라지고 이후 편집에 마커가 생기지 않는다.                                                     |
| 에디터만 해제                                                  | 연결이 스스로 해제되고 마커가 사라진다.                                                               |
| 모델 교체, 모델 없는 에디터에 연결                             | 이전 모델 마커가 비고 새 모델이 진단된다. 모델이 없으면 예외 없이 구독만 둔다.                        |
| 같은 URI 의 다른 모델을 다른 에디터에 연결한 뒤 이전 연결 해제 | 새 연결의 마커가 남는다.                                                                              |
| 같은 에디터에 다시 연결                                        | 입력마다 진단이 한 번만 돌고, 이전 `handle.dispose()` 는 아무 일도 하지 않는다.                       |
| 엔진 예외                                                      | 리스너 안에서는 마커를 비우고 던진다. 연결 시점에는 구독을 정리하고 호출자에게 던진다.                |
| 한도를 넘는 길이의 모델                                        | 원문을 읽지 않고 `diagnose()` 와 같은 `INPUT_LENGTH_LIMIT_EXCEEDED` 마커 하나가 생긴다.               |
| CRLF 모델에서 `\r` 과 `\n` 사이에 걸린 범위                    | 마커 좌표가 줄 안으로 보정된다.                                                                       |
| 검사 명령                                                      | `typecheck`, `lint`, `format:check`, Vitest, `build`, `npm pack --dry-run`, 웹사이트 빌드가 통과한다. |

### 사람 확인

| 입력 또는 동작                   | 기대 결과                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| 플레이그라운드에서 `${1 +}` 입력 | `+` 와 `}` 사이에 오류 밑줄이 보이고, 마우스를 올리거나 `F8` 을 누르면 메시지가 나온다. |
| 1행과 마지막 행의 밑줄에 마우스  | hover 가 패널에 잘리거나 고정 내비게이션에 가려지지 않는다.                             |
| 샘플 전환                        | 이전 샘플의 밑줄이 남지 않고 새 원문의 진단이 보인다.                                   |
| 큰 원문에서 반복 편집            | 연결 리스너와 마커 데코레이션 시간의 중앙값을 ADR 0035 에 기록한다.                     |
