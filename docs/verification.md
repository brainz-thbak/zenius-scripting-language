# 검증 가이드

Node.js 24 이상에서 `npm ci`로 의존성을 설치한다. 실행 명령의 기준은 [`package.json`](../package.json)이다.

| 확인할 대상        | 명령                   | 확인 기준                                                                                                 |
| ------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------- |
| 소스와 테스트 타입 | `npm run typecheck`    | TypeScript 진단 없이 종료한다.                                                                            |
| 린트 규칙          | `npm run lint`         | 명시적 `any`를 비롯한 오류를 확인한다.                                                                    |
| 포맷               | `npm run format:check` | 파일을 수정하지 않고 포맷 차이를 확인한다.                                                                |
| 동작 사례          | `npm test`             | 변경한 단계의 사례가 발견되고 실행되는지 확인한다.                                                        |
| 빌드               | `npm run build`        | 본체의 ESM·CommonJS 산출물, `./monaco`의 ESM 산출물, 대응하는 타입 선언과 공개 문서 원문이 생성된다.      |
| npm 패키지         | `npm pack --dry-run`   | 공개 진입점, 타입 선언, `llms.txt`, 문서 원문, EBNF 문법이 들어 있고 테스트 파일, ADR, 로드맵은 제외된다. |

## 단계별 동작 검증

- 파서는 표현식 구간 전체를 읽고 유효하지 않은 문법과 미등록 함수를 거부하는지 확인한다. EBNF의 내장 함수 이름과 코드의 등록 목록이 일치하는지도 확인한다. [파서 테스트](../tests/zsl.parser.test.ts)
- 검사기는 파서를 통과한 호출의 인자 수가 함수의 조건을 충족하지 않으면 오류를 내는지 확인한다. [검사기 테스트](../tests/zsl.checker.test.ts)
- 평가기는 같은 표현식 AST를 서로 다른 컨텍스트로 평가하고, 경로 조회와 존재 확인, 오류의 소스 범위를 확인한다. [평가기 테스트](../tests/zsl.evaluator.test.ts)
- 템플릿은 공개 API로 일반 텍스트의 보존과 문자열 삽입을 확인한다. 컴파일과 평가 오류의 소스 범위가 템플릿 원문을 가리키는지도 확인한다. [템플릿 테스트](../tests/zsl.template.test.ts)
- Monaco 연동은 언어 등록과 제공자 교체·해제, semantic tokens의 종류와 좌표, Monarch의 템플릿 경계 처리를 확인한다. [Monaco 테스트](../tests/zsl.monaco.test.ts)

## 빌드와 패키지 검증

- `npm run build`와 `npm pack --dry-run`에서 본체의 `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`, `dist/index.d.cts`와 `./monaco`의 `dist/monaco.mjs`, `dist/monaco.d.mts`를 확인한다. `dist/monaco.cjs`와 `dist/monaco.d.cts`는 생성되지 않는다.
- `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`, `dist/index.d.cts`와 본체 선언이 참조하는 파일에 `monaco-editor`가 없는지 검색한다. `dist/monaco.mjs`에 `monaco-editor` 런타임 import가 없는지도 확인한다.
- 빌드된 패키지를 저장소 밖의 소비자 프로젝트에 설치한다. `monaco-editor`를 설치하지 않은 환경에서 `@rnd2/zsl`을 ESM과 CommonJS로 가져와 `skipLibCheck: false`로 타입을 검사한다.

## 테스트 사례

단계별 사례는 해당 테스트 파일에 둔다. 파서와 평가기는 리터럴 사례를 공유한다. [공통 리터럴 사례](../tests/zsl.literal-cases.ts)

`npm test`는 `--passWithNoTests`를 사용하므로 출력에서 실행된 테스트 수를 확인한다.

문서만 수정했다면 상대 링크가 가리키는 파일과 문서에 적은 명령을 확인하고 포맷 검사를 실행한다.

## 긴 문자열 컴파일 성능

템플릿 구간 탐색과 렉서는 문자열 경계 규칙을 공유한다. 렉서는 문자열 안의 일반 문자를 UTF-16 코드 단위마다 콜백으로 검증하고, 같은 콜백에서 이스케이프를 디코딩한다. [문자열 스캐너](../src/lexer/quoted-string.ts)

Node.js 26.13.0의 릴리스 ESM 번들에서 `a` 8,000개와 줄바꿈 이스케이프 `\n`을 포함한 템플릿으로 측정한 `ZSL.compile()` 호출당 중앙값은 약 54 µs다. 같은 입력에서 렉서의 문자열 읽기만 콜백 없는 루프로 처리한 대조군은 약 43 µs다.

문자열 읽기 비용을 줄일 때는 템플릿 구간 오류의 우선순위와 이스케이프 오류의 UTF-16 범위를 유지한다. [템플릿 테스트](../tests/zsl.template.test.ts)
