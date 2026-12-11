# Zenius Scripting Language

Zenius Scripting Language(ZSL)는 Zenius 제품에서 전달받은 데이터로 조건을 판정하고 값을 계산하는 제한형 표현식 언어다. 템플릿은 일반 텍스트와 `${...}` 표현식 구간으로 구성된다.

## 표현식 범위

- 중첩 괄호, 사칙연산 `+`, `-`, `*`, `/`, 나머지 `%`와 `+` 문자열 연결
- 단항 `-`로 숫자의 부호 반전 `-1`, `-event::delta`
- 동등 비교 `==`, `!=`와 크기 비교 `<`, `<=`, `>`, `>=`
- 삼항 연산 `조건 ? 참일 때의 값 : 거짓일 때의 값`
- 논리 연산 `&&`, `||`와 널 병합 연산 `??`
- [등록된 내장 함수 호출](docs/functions.md)

변수 선언, 할당, 함수 선언, 제어문과 직접 속성 접근은 문법에서 제외한다. 전역 변수와 미등록 함수는 사용할 수 없다.

알림에 날짜와 시간을 표시하려면 [`FORMAT_DATE`](docs/functions/format-date.md)에 ISO 날짜·시간 문자열 또는 UTC 에포크 밀리초와 출력 시간대를 전달한다. 문자열로 받은 숫자와 날짜·시간의 크기를 비교하려면 [`NUM`](docs/functions/num.md)과 [`DATE`](docs/functions/date.md)로 숫자로 바꾼다.

## 개발 문서

작업에 필요한 기준 문서는 [AGENTS.md의 작업별 안내](AGENTS.md#작업별-안내)에서 찾을 수 있다.

## 개발 명령

Node.js 24 이상과 npm이 필요하다. `npm ci`로 의존성을 설치한다.

| 명령                   | 동작                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `npm run build`        | TypeScript 소스를 Vite로 빌드해 ESM 및 CommonJS 파일과 타입 선언을 `dist/`에 생성한다. |
| `npm run typecheck`    | 소스와 테스트의 TypeScript 타입을 검사한다.                                            |
| `npm test`             | Vitest를 한 번 실행한다.                                                               |
| `npm run test:watch`   | 파일 변경을 감시하고 Vitest를 실행한다.                                                |
| `npm run lint`         | Biome으로 린트 규칙을 검사한다.                                                        |
| `npm run format`       | Biome으로 포맷을 적용한다.                                                             |
| `npm run format:check` | 파일을 수정하지 않고 포맷을 검사한다.                                                  |

## 플레이그라운드와 문서 사이트

루트에서 ZSL을 빌드한 뒤 웹 사이트의 의존성을 설치하고 개발 서버를 실행한다.

```sh
npm ci
npm run build
npm ci --prefix website
npm --prefix website run dev
```

플레이그라운드에서 템플릿과 JSON 컨텍스트를 편집하고 평가 결과를 확인한다. 사이트 설정과 React 코드는 `website/`에 있다. 문서 페이지는 `docs/`의 Markdown을 읽는다. 엔진 코드를 수정하면 루트에서 `npm run build`를 다시 실행한다.

GitHub Pages는 **GitHub Actions**를 배포 소스로 사용한다. `main`에 푸시하면 **Deploy the ZSL website** 워크플로가 자동으로 실행된다. **Actions**에서 같은 워크플로를 수동으로 실행할 수도 있다. 워크플로는 GitHub Pages의 URL 경로에 맞춰 `website/build`에 정적 사이트를 생성하고 배포한다.
