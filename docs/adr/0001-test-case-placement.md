# 0001 테스트 사례의 배치

## 기존 구조

`zsl.cases.ts`에 리터럴, 연산 결과, 문법·함수 검사 실패 사례를 모아 두었다. 각 테스트 파일은 필요한 사례를 가져와 직접 등록했다. `zsl.suite.ts`의 공통 등록 함수는 미사용 상태였다.

## 결정

- 각 단계에서만 쓰는 사례는 해당 `.test.ts`에 두고 검증 코드 옆의 `it.each()`로 등록한다. 공통 등록 함수는 제거한다.
- 파서와 평가기가 함께 쓰는 리터럴 사례는 공통 파일에 둔다. [공통 리터럴 사례](../../tests/zsl.literal-cases.ts)

## 관련 로드맵

- [alpha.2 사칙연산과 괄호](../roadmap/0.1.0-alpha/alpha.2.md)
- [alpha.3 삼항 연산, 논리 연산과 널 병합](../roadmap/0.1.0-alpha/alpha.3.md)
- [alpha.6 AST 조회와 테스트 구조](../roadmap/0.1.0-alpha/alpha.6.md)
