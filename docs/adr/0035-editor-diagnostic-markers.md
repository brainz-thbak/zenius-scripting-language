# 0035 에디터 연결과 진단 마커

## 배경

alpha.5 는 monaco 에디터의 템플릿에서 [진단](../api-reference/diagnose.md) 위치에 밑줄과 메시지를 보여 준다. [ADR 0029](0029-shared-segment-results-for-compile-and-diagnostics.md#alpha5-가-정할-것)는 두 가지를 alpha.5 에 남겼다. `diagnose()` 가 ZSL 오류가 아닌 예외를 던질 때 편집기가 멈추지 않게 처리하는 방법과, 진단을 내용 변경마다 부를지 지연해서 부를지다. [alpha.5 로드맵](../roadmap/0.2.0-alpha/alpha.5.md)

`monaco-editor` 0.57.0 에서 확인한 동작은 다음과 같다. 괄호 안 경로는 `monaco-editor/esm/vs/` 아래 소스다.

- `monaco.editor.setModelMarkers(model, owner, markers)` 는 마커를 에디터가 아니라 모델 URI 와 `owner` 단위로 저장한다. 같은 `owner` 로 빈 배열을 넣으면 그 모델을 보는 모든 에디터에서 밑줄이 사라진다. (`platform/markers/common/markerService.js`)
- 마커 데코레이션은 모델당 앞의 500개까지만 그린다. 빈 범위 마커는 그대로 유지된다. 줄의 마지막 비공백 문자보다 앞에서 단어 글자에 붙어 있으면 밑줄이 그 단어로 넓어지고, 그 밖에는 경계를 중심으로 한 글자 폭으로 그려진다. (`editor/common/services/markerDecorationsService.js`, `editor/browser/viewParts/decorations/decorations.js`)
- 마커 메시지는 `features/hover/register` 가 등록하는 마우스 hover 와 `features/gotoError/register` 가 등록하는 `F8` 오류 이동 위젯에 보인다. hover 는 `gotoError` 를 정적으로 가져와 `F8` 이동도 함께 등록한다. 경량 진입점 `monaco-editor/editor` 만 쓰면 밑줄은 그려지지만 메시지는 보이지 않는다.
- 에디터 이벤트(`Emitter`)는 리스너 예외를 잡아 `onUnexpectedError` 로 넘긴다. 기본 처리기는 `setTimeout` 으로 다시 던지고, 다른 리스너와 편집은 계속된다. monaco 가 취소로 판별하는 예외(`isCancellationError`)는 보고하지 않는다. (`base/common/event.js`, `base/common/errors.js`)
- `editor.dispose()` 는 모델을 먼저 떼므로 정리 시점에 `editor.getModel()` 이 `null` 이다. 에디터는 모델 교체·해제 때 자기가 만든 모델만 해제하므로, 그 밖의 모델에 넣은 마커는 에디터 해제 뒤에도 남는다. `monaco.editor.create(el, { model: null })` 로 모델 없이 에디터를 만들 수 있다.
- 대용량 최적화를 켠 모델이 만들 때 268,435,456(256 × 1024 × 1024) UTF-16 코드 단위를 넘으면 `model.getValue()` 가 예외를 던진다. `model.getPositionAt()` 은 CRLF 모델에서 `\r` 과 `\n` 사이 오프셋에 줄 최대 열을 넘는 위치를 돌려준다. `model.validateRange()` 는 그런 위치를 줄 안으로 옮기고, 서로게이트 쌍 가운데에 걸친 비어 있지 않은 범위는 쌍 전체를 덮도록 넓히고, 빈 범위는 넓히지 않고 쌍 앞으로 옮긴다.
- 플레이그라운드의 에디터 패널과 래퍼는 `overflow: hidden` 이라 에디터 상자 안에 그리는 위젯은 잘릴 수 있다. hover 의 `z-index` 는 50 이고 Docusaurus 고정 내비게이션은 200 이라, 위치를 고정한 hover 도 내비게이션과 겹치면 그 뒤에 가려진다. [스타일](../../website/src/css/custom.css)

기본 입력 한도(16,384자) 안에서 `'${}'` 를 5,461번 반복한 원문(16,383자)에서 `diagnose()` 는 Node 26 에서 중앙값 9.84ms, 오류 2,730개(`'${1 +}'`)에서 5.00ms 가 걸린다. 위치 변환과 마커 생성 비용은 포함하지 않은 값이다.

## 결정

### 연결 함수

- `@rnd2/zsl/monaco` 가 `attachZsl(monaco, editor, options?)` 를 내보낸다. 반환값은 `IDisposable` 이다.
- 첫 인자는 `monaco.editor.setModelMarkers` 만 요구하는 전용 공개 타입이다. `ZslMonaco` 와 `registerZslLanguage` 는 바꾸지 않는다. `editor` 와 모델은 구조 타입으로 받는다. `getModel()` 의 모델 반환 타입과 `setModelMarkers()` 의 모델 매개변수를 같은 타입 인자로 묶는다. 모델의 `uri.toString()` 은 Monaco 와 같은 마커 키를 얻는 데 쓴다. [ADR 0031](0031-monaco-entry-and-language-registration.md)
- 마커 심각도는 `MarkerSeverity.Error` 값 `8` 을 쓰고 `monaco-editor` 는 타입으로만 가져온다. 어댑터 산출물에 `monaco-editor` 런타임 import 가 없다.
- `options` 는 `{ readonly zsl?: ZSL | undefined }` 다. 생략하면 기본 `ZSL` 을 만든다. 하이라이트와 같은 입력 길이 한도를 쓰려면 `registerZslLanguage` 와 같은 인스턴스를 넘긴다.
- 모델 언어는 확인하지 않는다. `attachZsl` 한 에디터의 모델은 ZSL 원문으로 본다.

### 진단과 마커

- 모델 내용이 바뀔 때마다 동기로 진단해 마커를 바꾼다. 지연 실행은 하지 않는다.
- 마커 `owner` 는 `'zsl'` 이다. 진단마다 `severity`(Error), `code`, `message` 와 범위를 넣는다. 범위는 `model.getPositionAt` 으로 바꾼 뒤 `model.validateRange` 로 확정한다.
- `model.getValueLength()` 가 `zsl.maxInputLength` 를 넘으면 원문을 읽지 않고 `diagnose()` 와 같은 `INPUT_LENGTH_LIMIT_EXCEEDED` 진단 하나(`[maxInputLength, length)`)를 마커로 넣는다.
- 진단 범위는 위치 변환 외에 넓히거나 줄이지 않는다. 빈 범위(`${1 +}` 의 `[5, 5)`)도 빈 범위로 넘긴다. 마커 좌표는 `validateRange` 가 보정한 결과를 따른다.

### 수명

- 연결하는 즉시 현재 모델을 진단한다. 모델이 없으면 구독만 둔다.
- 에디터 모델이 바뀌면 이전 모델의 자기 마커를 비우고, 새 모델이 있으면 진단한다.
- 연결은 현재 모델을 기억한다. `dispose()` 는 구독을 끊고 그 모델의 자기 마커를 비운 뒤 참조를 놓는다. 두 번째 호출부터는 아무 일도 하지 않는다.
- `editor.onDidDispose` 에서 연결이 스스로 해제한다.
- 같은 에디터에 다시 `attachZsl` 을 부르면 이전 연결을 해제하고 새 연결로 바꾼다. 교체된 연결의 `dispose()` 는 아무 일도 하지 않는다.
- Monaco 는 모델 URI 와 owner 로 마커를 저장한다. 모듈은 `monaco.editor` 객체마다 모델 URI 별 마지막 마커 작성 연결을 기억하고, 그 연결이 마커를 비우면 항목을 지운다. 모델을 다른 에디터로 옮기거나 같은 URI 로 다시 열 때 이전 연결이 새 연결의 마커를 지우지 않는다.
- 한 모델에는 동시에 한 연결만 둔다. 두 연결이 같은 모델을 동시에 보면 마지막으로 진단한 연결의 마커가 남는다.

### 엔진 예외

- `getValue()` 나 `diagnose()` 가 예외를 던지면 그 모델의 자기 마커를 비운다.
- 내용 변경·모델 교체 리스너 안에서는 비운 뒤 그 예외를 그대로 던진다. monaco 가 리스너 예외를 격리해 `onUnexpectedError` 로 보고하고(취소 예외 제외) 편집은 계속된다.
- `attachZsl` 호출 중 연결 직후 진단에서 난 예외는 등록한 구독을 정리하고 호출자에게 그대로 던진다.
- 공개 API 에 오류 콜백을 두지 않는다.

### 플레이그라운드

- [ZSL 에디터](../../website/src/playground/ZslMonacoEditor.tsx)는 `monaco-editor/features/hover/register` 와 `monaco-editor/features/gotoError/register` 를 가져온다.
- 에디터 옵션에 `fixedOverflowWidgets: true` 를 둬 hover 가 패널의 `overflow: hidden` 에 잘리지 않게 한다.
- 스타일에서 ZSL 에디터 안 hover 의 `z-index` 를 고정 내비게이션보다 높여 hover 가 내비게이션 위에 그려지게 한다.
- 모델 줄바꿈을 LF 로 맞춘 뒤 `attachZsl(monaco, editor)` 로 연결하고, 정리에서 연결을 해제한 뒤 에디터를 해제한다.
- 샘플 전환처럼 바깥에서 받은 값으로 모델 내용을 바꿀 때는 오류 이동 위젯을 닫는다.

## 근거와 결과

에디터마다 부르는 함수 하나가 구독, 현재 모델, 마커의 수명을 모두 맡는다. `registerZslLanguage` 가 `onDidCreateModel` 로 모든 `'zsl'` 모델을 자동 진단하면 호출은 줄지만 옵션이 전역 하나가 되고, [alpha.6](../roadmap/0.2.0-alpha/alpha.6.md) 의 에디터별 `getSchema` 와 맞지 않는다.

연결 직후 진단이 없으면 초기 값의 오류가 첫 입력 전까지 보이지 않는다. 현재 모델을 기억하면 에디터에서 모델이 빠진 뒤에도 마커를 지울 수 있다. 모델 URI 별 마지막 작성자를 기억하면 이전 모델을 정리할 때 같은 URI 에 새 연결이 넣은 마커가 남는다. 참조 수를 세어 여러 연결의 동시 공유를 지원하는 방식은 연결마다 다른 `ZSL` 옵션이 충돌하는 규칙을 새로 만들어야 해 택하지 않는다.

빌드한 플레이그라운드(Chromium, 편집 20회 중앙값)에서 연결 리스너는 보통 원문에서 한 프레임(16ms) 안이다. 여러 줄로 된 16k자 원문은 줄마다 오류가 있어도 리스너 4.1ms, monaco 마커 데코레이션 0.8ms 다. 한 줄에 `'${}'` 5,461개를 둔 최악 원문은 편집 한 번에 약 147ms 가 걸린다. 리스너가 40ms(대부분 `diagnose()`)이고, monaco 마커 데코레이션이 78ms 다. 데코레이션은 빈 범위 마커마다 긴 줄에서 단어를 찾는다. 이 최악 원문은 한 줄에 오류가 수천 개인 입력에서만 나오고, 비용의 절반 이상이 monaco 의 마커 처리라 지연 실행으로도 한 번 실행할 때의 멈춤은 줄지 않는다. 지연 실행은 밑줄이 늦게 나오고 타이머 취소, 해제된 모델, 낡은 버전 확인이 필요하다. 그래서 동기 진단을 유지한다.

엔진 예외 시 이전 마커를 남기면 편집 뒤 밑줄이 맞지 않는 원문을 가리킨다. 직접 `setTimeout` 으로 다시 던지면 monaco 의 격리·보고와 겹치고 앱이 바꾼 monaco 오류 처리기를 건너뛰며, 연결 시점 예외를 호출자가 잡지 못한다. 리스너 안에서는 그대로 던지고 호출 시점에는 동기로 던지면 `registerZslLanguage` 의 실패 처리와 같은 모양이 된다.

길이를 먼저 보는 방식은 [semantic tokens 제공자](../../src/monaco/semantic-tokens.ts)와 같다. 한도를 넘은 원문을 매 입력마다 문자열로 만들지 않고, 아주 큰 모델에서도 길이 초과 밑줄을 보여 준다. `validateRange` 는 CRLF 처럼 `getPositionAt` 이 줄 밖 위치를 돌려주는 경우에도 마커 좌표를 줄 안에 둔다.

hover 를 가져오면 첫 페이지 monaco 모듈이 비압축 기준 약 636KB 늘어난다. 마우스 위치에서 마커 메시지를 보여 주는 경로가 hover 뿐이라 받아들인다. `gotoError` 는 hover 가 이미 가져오지만 `F8` 이동을 monaco 내부 import 구조에 기대지 않도록 명시한다.

## 확인 사례

| 입력 또는 동작                                          | 기대 결과                                                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `${1 +}` 모델에 연결                                    | 연결 직후 `MISSING_OPERAND` 마커가 1행 6열 빈 범위에 생긴다.                                                                                |
| `${1 +}` 을 `${1 + 2}` 로 고침                          | 마커가 빈 배열이 된다.                                                                                                                      |
| `handle.dispose()` 두 번 호출 뒤 편집                   | 마커가 사라지고 이후 편집에 마커가 생기지 않는다.                                                                                           |
| 에디터만 `dispose()`                                    | 연결이 해제되고 기억한 모델의 마커가 사라진다.                                                                                              |
| 모델 교체, 모델 없는 에디터에 연결                      | 이전 모델 마커가 비고 새 모델이 진단된다. 모델이 없으면 예외 없이 구독만 둔다.                                                              |
| 모델을 에디터 A 에서 B 로 옮김                          | A 의 정리가 B 가 넣은 마커를 지우지 않는다.                                                                                                 |
| 같은 에디터에 다시 연결                                 | 입력마다 진단이 한 번만 돈다. 이전 handle 의 `dispose()` 는 아무 일도 하지 않는다.                                                          |
| 리스너 안 엔진 예외, 연결 시점 엔진 예외                | 마커를 비우고 그대로 던진다. 연결 시점에는 구독을 정리하고 호출자에게 던진다.                                                               |
| 한도를 넘는 길이의 모델                                 | `getValue()` 없이 `diagnose()` 와 같은 `INPUT_LENGTH_LIMIT_EXCEEDED` 진단 하나가 마커가 된다.                                               |
| CRLF 모델에서 `\r` 과 `\n` 사이에 걸린 범위             | 마커 좌표가 `validateRange` 로 줄 안에 들어온다.                                                                                            |
| 플레이그라운드에서 `${1 +}` 입력 후 밑줄에 마우스, `F8` | `+` 와 `}` 사이에 밑줄이 보이고 hover 와 `F8` 에 메시지가 나온다. 1행·마지막 행 hover 가 패널에 잘리거나 고정 내비게이션에 가려지지 않는다. |
| 플레이그라운드에서 원문별 반복 편집                     | 여러 줄 16k자(줄마다 오류) 리스너 4.1ms·데코레이션 0.8ms, 한 줄 `'${}'` 5,461개 리스너 40ms·데코레이션 78ms·편집당 약 147ms.                |

## 관련 로드맵

- [alpha.5 오류 밑줄](../roadmap/0.2.0-alpha/alpha.5.md)
- [alpha.6 스키마와 경로 완성](../roadmap/0.2.0-alpha/alpha.6.md)
- [ADR 0029 컴파일과 진단이 공유하는 구간 결과](0029-shared-segment-results-for-compile-and-diagnostics.md)
- [ADR 0031 monaco 하위 진입점과 언어 등록](0031-monaco-entry-and-language-registration.md)
- [ADR 0033 플레이그라운드의 monaco 통합](0033-playground-monaco-integration.md)
