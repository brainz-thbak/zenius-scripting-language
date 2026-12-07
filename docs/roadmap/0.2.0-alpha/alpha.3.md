# 0.2.0-alpha.3 `@rnd2/zsl/monaco` 와 하이라이트

monaco 에디터에 ZSL 언어를 등록하고, 엔진의 토큰 목록으로 템플릿을 하이라이트한다.

| 구성        | 예시                          | 적용 규칙                                                                   |
| ----------- | ----------------------------- | --------------------------------------------------------------------------- |
| 하위 진입점 | `@rnd2/zsl/monaco`            | monaco 연결만 담는다. 본체 진입점 `@rnd2/zsl` 은 monaco 를 참조하지 않는다. |
| 언어 등록   | `registerZslLanguage(monaco)` | 앱에서 한 번 호출한다. 언어 id 와 하이라이트 제공자를 등록한다.             |
| 하이라이트  | `알림: ${event::severity}`    | 텍스트, `${ }` 구분자, 경로, 함수 이름, 리터럴, 연산자를 구별해 칠한다.     |

```ts
import * as monaco from 'monaco-editor'
import { registerZslLanguage } from '@rnd2/zsl/monaco'

registerZslLanguage(monaco)
```

ZSL 을 쓰는 Zenius SIEM FE 는 `monaco-editor` 0.57.0 을 이미 쓴다. 이벤트 메시지 템플릿 입력창은 antd `Textarea` 다.

이 버전에서 정할 것:

- **monaco 지원 범위** — peerDependency 버전 범위. `@rnd2/zsl/monaco` 를 ESM 만 낼지 CommonJS 도 낼지.
- **토큰 종류와 테마** — semantic token 종류 이름과 기본 색을 패키지가 줄지 쓰는 쪽이 정할지. 테마의 semantic highlighting 을 누가 켤지.
- **토큰 표시 방식** — 이어지는 오류 토큰과 닫히지 않은 `${` 뒤의 원문을 어떻게 칠할지, 여러 줄 토큰을 줄 단위로 나누는 방법, 식별자를 경로 키와 함수 이름으로 나누는 규칙. alpha.1 의 토큰 계약 위에서 정한다. [ADR 0026](../../adr/0026-public-token-contract.md#alpha3-이-정할-것)

## 구현 범위

- monaco 를 `import` 하지 않는다. 쓰는 쪽이 자기 monaco 인스턴스를 넘기고, 패키지는 타입만 참조한다(`import type`). 쓰는 쪽과 다른 monaco 사본이 번들에 들어가거나 버전이 어긋나는 것을 막는다.
- `monaco-editor` 를 선택적 peerDependency 로 두고 지원 범위를 적는다. [패키지 설정](../../../package.json)
- `exports` 를 `.` 와 `./monaco` 로 나누고, vite 빌드와 타입 선언 생성에 진입점을 추가한다. [빌드 설정](../../../vite.config.ts)
- 하이라이트는 alpha.1 의 토큰 목록을 semantic tokens 제공자로 넘긴다. `${ }` 표현식은 여러 줄에 걸칠 수 있어 줄 단위 토크나이저(Monarch)로는 엔진과 같은 결과를 보장할 수 없다. Monarch 는 일반 텍스트와 `${` · `}` 구분자만 칠한다.
- 엔진 범위는 UTF-16 오프셋이다. monaco 위치로 바꿀 때 `model.getPositionAt` 을 쓴다.
- monaco 인스턴스를 인자로 받으므로 Vitest 에서는 필요한 메서드만 가진 객체를 넘겨 등록 내용을 확인한다. 실제 색은 alpha.4 의 플레이그라운드에서 확인한다.

## 확인 기준

| 입력 또는 동작                       | 기대 결과                                                       |
| ------------------------------------ | --------------------------------------------------------------- |
| `registerZslLanguage` 호출           | 언어 id, Monarch 토크나이저, semantic tokens 제공자를 등록한다. |
| `${a\n+\n1}` 의 semantic tokens      | 둘째·셋째 줄의 `+`, `1` 이 표현식 토큰으로 나온다.              |
| 본체 진입점(`@rnd2/zsl`) 빌드 산출물 | `monaco-editor` 참조가 없다.                                    |
| `npm pack --dry-run`                 | `@rnd2/zsl/monaco` 의 산출물과 타입 선언이 포함된다.            |
