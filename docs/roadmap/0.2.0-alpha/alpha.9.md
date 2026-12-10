# 0.2.0-alpha.9 스키마에 없는 경로

템플릿의 경로가 스키마에 없는 키를 가리키면 경고로 알린다.

| 구성      | 예시                                      | 적용 규칙                                               |
| --------- | ----------------------------------------- | ------------------------------------------------------- |
| 없는 경로 | `${event::sevrity}`                       | 스키마의 `event` 에 `sevrity` 키가 없으면 보고한다.     |
| 판정      | `fields: [{ name: 'severity' }]`          | `fields` 목록은 키 전부다. `fields` 가 없으면 모름이다. |
| 에디터    | `attachZsl(…, { getSchema, checkPaths })` | `checkPaths: true` 면 경고 밑줄을 보인다. 기본은 끈다.  |

```ts
const schema: ZslSchema = [{ name: 'event', fields: [{ name: 'severity' }] }]

zsl.checkPaths('${event::sevrity}', schema)
// [{ code: 'UNKNOWN_PATH_KEY', message: '…', span: { start: 9, end: 16 } }]

const handle = attachZsl(monaco, editor, {
  getSchema: () => schema,
  checkPaths: true,
})
handle.refresh() // 스키마를 바꾼 뒤
```

키 이름을 잘못 쓴 경로는 컴파일에서 걸리지 않는다. `${event::sevrity}` 는 `null` 을 출력한다. 경고를 켜는 쪽은 스키마가 키 전부를 담아야 한다. Zenius SIEM FE 의 스키마가 이 조건을 만족하는지는 확인 전이다.

이 버전에서 정한 것:

- **엔진 API** — `ZSL#checkPaths(source, schema)` 가 `UNKNOWN_PATH_KEY` 진단 목록을 돌려준다. `diagnose()` 는 바꾸지 않는다. 입력 한도를 넘거나 `schema` 가 `undefined` 면 빈 배열이다. [ADR 0039](../../adr/0039-unknown-schema-path-warnings.md#엔진-api)
- **판정** — `fields` 목록에 없는 키를 보고한다. 키는 평가와 같이 찾는다. `EXIST`·`??` 를 포함한 모든 정적 경로를 검사하고, 파싱·검사 오류가 있는 `${}` 구간은 건너뛴다. 없는 키가 있는 경로마다 처음 없는 키를 가리키는 진단 하나를 낸다. [ADR 0039](../../adr/0039-unknown-schema-path-warnings.md#판정-규칙)
- **monaco** — `attachZsl` 의 `checkPaths` 옵션이 Warning 마커를 더하고, 반환값의 `refresh()` 가 편집 없이 갱신한다. 연결 뒤에 `getSchema()` 나 `checkPaths()` 가 실패하면 오류 마커는 남는다. [ADR 0039](../../adr/0039-unknown-schema-path-warnings.md#monaco-연결)
- **플레이그라운드** — 경고를 켠다. [ADR 0039](../../adr/0039-unknown-schema-path-warnings.md#플레이그라운드)

## 구현 범위

설계 결정은 [ADR 0039](../../adr/0039-unknown-schema-path-warnings.md) 를 따른다.

- 스키마 읽기와 키 찾기를 [완성 모듈](../../../src/completion/complete.ts)에서 `src/schema/` 로 옮겨 함께 쓰고, 호출 안에서 목록별 `Map` 과 NFC 색인을 재사용한다.
- `ZSL#checkPaths` 와 명시적 스택을 쓰는 전용 경로 순회를 더한다. [ZSL](../../../src/zsl/zsl.ts)
- [에디터 연결](../../../src/monaco/attach-zsl.ts)에 `checkPaths` 옵션, Warning 마커, `refresh()`, 예외 처리를 더한다.
- 플레이그라운드의 [ZSL 에디터](../../../website/src/playground/ZslMonacoEditor.tsx)가 경고를 켜고 컨텍스트 변경에 `refresh()` 를 부른다. [스키마 생성](../../../website/src/playground/schema.ts)은 원시값·`null` 에 `fields: []` 를 두고 잘못된 컨텍스트에 `undefined` 를 돌려준다. ["목록 다루기" 샘플](../../../website/src/playground/samples.ts)의 컨텍스트에 `alert::tags` 를 더한다.
- [공개 API](../../api.md), [Monaco Editor 연동](../../api-reference/monaco.md), [ZslSchema](../../api-reference/schema.md)에 계약을 쓰고, API 참조에 `checkPaths` 문서를 더해 목차·사이드바·`llms.txt` 에 넣는다.
- 패키지 버전을 `0.2.0-alpha.9` 로 올린다.

## 범위 밖

- 값 타입 검사(`COUNT`·`JOIN` 인자 타입 등).
- 스키마에 닫힘 여부를 표시하는 속성.
- 비슷한 키를 제안하는 빠른 수정.
- 파싱·검사 오류가 있는 구간의 경로 검사.
- 한 모델을 여러 연결이 공유하는 경우.

## 확인 기준

### 자동 확인

`tests/zsl.diagnostics.test.ts` 의 `checkPaths` `it.each` 표 하나가 아래를 확인한다. 스키마는 `[{ name: 'event', fields: [{ name: 'severity' }, { name: 'tags' }] }]` 이다.

| 입력 또는 동작                                               | 기대 결과                                |
| ------------------------------------------------------------ | ---------------------------------------- |
| `${event::sevrity}`, `${evnt::severity}`                     | `[9, 16)`, `[2, 6)` 진단                 |
| `${event::severity}`, `${event::severity::x}`                | 빈 배열                                  |
| 스키마 `[]`, `undefined`                                     | 진단 하나, 빈 배열                       |
| `${event::Severity}`, NFC 키와 NFD 구간                      | 진단 하나, 빈 배열                       |
| `EXIST`·`??`·`JOIN` 안의 없는 키                             | 각각 진단 하나                           |
| `${event::sevrity + event::cont}`                            | 진단 두 개                               |
| `${event::(event::feild)::x}`                                | `feild` 진단 하나                        |
| `${NUM(event::typo, 0)} ${event::sevrity}`                   | 뒤 구간의 진단 하나                      |
| 입력 한도를 높인 인스턴스에서 20,000단계 중첩 식의 안쪽 오타 | 진단 하나                                |
| 입력 한도를 넘는 원문                                        | 빈 배열                                  |
| 문자열이 아닌 원문, 형식이 잘못된 스키마                     | `ZslInvalidSourceTypeError`, `TypeError` |

`tests/zsl.monaco.test.ts` 의 `attachZsl` 사례 다섯이 모의 monaco 객체로 확인한다.

| 입력 또는 동작                             | 기대 결과                                           |
| ------------------------------------------ | --------------------------------------------------- |
| `checkPaths: true` 로 연결                 | Warning 마커와 Error 마커가 함께 생긴다.            |
| 스키마를 바꾼 뒤 `refresh()`, 해제 뒤 호출 | 마커가 갱신되고, 해제 뒤에는 아무 일도 하지 않는다. |
| 연결 뒤 갱신에서 `getSchema()` 예외        | Error 마커만 남고 같은 예외를 던진다.               |
| `getSchema()` 안에서 원문을 바꿈           | 최종 마커가 새 원문 기준이다.                       |
| `getSchema()` 안에서 모델을 바꿈           | 예외 없이 새 모델의 마커가 남는다.                  |

| 검사 명령 | 기대 결과                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------- |
| 전체      | `typecheck`, `lint`, `format:check`, Vitest, `build`, `npm pack --dry-run`, 웹사이트 빌드가 통과한다. |

### 사람 확인

| 입력 또는 동작                              | 기대 결과                                       |
| ------------------------------------------- | ----------------------------------------------- |
| 플레이그라운드에서 `${event::sevrity}` 입력 | `sevrity` 에 경고 밑줄, hover 에 메시지가 있다. |
| 컨텍스트 JSON 에 그 키를 더하거나 뺌        | 편집 없이 밑줄이 갱신된다.                      |
| 컨텍스트 JSON 을 깨뜨림                     | 경로 경고가 없다.                               |
| "목록 다루기" 샘플을 엶                     | 경로 경고가 없다.                               |
