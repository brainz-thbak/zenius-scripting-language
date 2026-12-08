# 0034 플레이그라운드 에디터의 textarea 입력과 접근성 모드

## 배경

[ADR 0033](0033-playground-monaco-integration.md) 은 플레이그라운드 템플릿 입력창을 `monaco-editor` 0.57.0 으로 바꾸고, Chromium 의 monaco 가 `<textarea>` 대신 EditContext `<div>` 를 입력 요소로 만든다는 점을 전제로 입력창 이름을 `h2` + `aria-labelledby` + monaco `ariaLabel` 로 연결했다. 입력 방식과 접근성 옵션은 monaco 기본값을 따랐다. [alpha.4 로드맵](../roadmap/0.2.0-alpha/alpha.4.md)

커밋 전 반복 리뷰에서 Chromium 158 접근성 트리로 다음을 확인했다.

- 기본값 `accessibilitySupport: 'auto'` 에서는 monaco 가 화면 읽기 프로그램을 감지하기 전까지 입력 요소의 접근성 값을 비워 둔다. 기존 `textarea` 는 처음부터 원문을 노출했다.
- `accessibilitySupport: 'on'` 으로 켜도 EditContext 입력은 긴 줄의 접근성 값을 앞뒤 500자만 남기고 가운데를 생략해 노출한다. 1,510자 템플릿(`'BEGIN ' + '0123456789'.repeat(150) + ' END'`)에서 보조 입력이 끝의 `END` 를 선택하고 입력하면, 잘린 값 기준 오프셋 `[998, 1001)` 이 모델에 적용되어 원문 중간의 `234` 가 바뀐다. 기대 위치는 `[1507, 1510)` 이다.
- EditContext 입력은 포커스가 없을 때 접근성 값을 갱신하지 않는다. 템플릿에 포커스가 없는 동안 샘플을 바꾸면 화면과 결과는 새 샘플인데 접근성 값은 이전 샘플에 머문다.
- 같은 빌드에서 에디터 옵션 `editContext: false` 를 주면 monaco 가 내부 `<textarea>` 로 입력을 받고, 위 두 현상이 사라진다. 접근성 값은 원문 1,510자 전체를 노출하고 포커스와 무관하게 현재 템플릿을 따른다.

## 결정

- 플레이그라운드의 monaco 에디터는 `editContext: false` 로 만들어 모든 브라우저에서 monaco 내부 `<textarea>` 입력을 쓴다.
- `accessibilitySupport: 'on'` 으로 화면 읽기 프로그램 감지 여부와 무관하게 원문을 접근성 값으로 노출한다.
- 입력창 이름 연결은 ADR 0033 대로 `h2` + `aria-labelledby` + monaco `ariaLabel` 을 유지한다. 내부 `<textarea>` 도 monaco 가 만들므로 `<label htmlFor>` 는 여전히 쓸 수 없다.
- 플레이그라운드 [스타일](../../website/src/css/custom.css)은 ADR 0033 대로 컨텍스트 입력창의 `textarea` 만 선택해 monaco 내부 `<textarea>` 에 적용되지 않게 한다. 이 규칙은 Chromium 에도 적용된다.
- ADR 0033 의 나머지 결정은 그대로 적용한다.

## 근거와 결과

EditContext 는 IME 와 입력 처리를 브라우저 API 로 받는 새 경로지만, monaco 0.57.0 에서는 접근성 값을 줄여 노출하는 방식 때문에 보조 입력의 선택 오프셋이 원문과 어긋나 템플릿이 의도하지 않은 위치에서 바뀐다. 템플릿 원문은 평가 결과와 복사 문자열에 그대로 반영되므로 편집 위치 오류는 출력 오류가 된다. `textarea` 입력은 기존 플레이그라운드와 같은 접근성 동작을 주고, 옵션 하나로 두 현상을 모두 없앤다.

`accessibilitySupport: 'auto'` 를 유지하면 감지되지 않은 보조 기술 사용자는 입력창 이름만 듣고 내용을 읽지 못한다. `'on'` 은 감지 여부와 무관하게 기존 `textarea` 와 같은 정보를 준다.

`editContext: false` 를 쓰면 Chromium 의 EditContext 전용 개선을 받지 못한다. monaco 가 이후 버전에서 EditContext 접근성 값을 원문 오프셋과 맞추면 이 결정을 다시 검토한다.

실제 VoiceOver·NVDA 음성 출력은 확인하지 않았다. 확인은 Chromium 접근성 트리와 보조 입력 선택 모사로 했다.

## 확인 사례

| 입력 또는 동작                                                                     | 기대 결과                                                 |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Chromium 에서 첫 샘플을 열고 템플릿 textbox 의 접근성 값 확인                      | 포커스 전에도 첫 샘플 원문이 접근성 값으로 나온다.        |
| 템플릿을 `내 템플릿` 으로 바꾼 뒤 접근성 값 확인                                   | 접근성 값이 `내 템플릿` 이다.                             |
| 1,510자 템플릿에서 보조 입력이 끝의 `END` 를 선택하고 `MARK` 입력                  | 원문 `[1507, 1510)` 의 `END` 만 `MARK` 로 바뀐다.         |
| 템플릿에 포커스가 없는 상태에서 다른 샘플 선택                                     | 접근성 값이 새 샘플 원문으로 바뀐다.                      |
| 휠 스크롤, `Tab` 이동, 하이라이트, LF 줄바꿈, 오류 범위 선택, 컨텍스트 입력 스타일 | ADR 0033 과 alpha.4 로드맵의 확인 기준이 그대로 통과한다. |

## 관련 로드맵

- [alpha.4 플레이그라운드의 monaco](../roadmap/0.2.0-alpha/alpha.4.md)
- [ADR 0033 플레이그라운드의 monaco 통합](0033-playground-monaco-integration.md)
