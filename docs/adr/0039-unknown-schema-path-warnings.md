# 0039 스키마에 없는 경로 경고

## 배경

alpha.9 는 alpha.6 의 스키마에 없는 경로를 템플릿에서 찾아 보고한다. [alpha.9 로드맵](../roadmap/0.2.0-alpha/alpha.9.md)

키 이름을 잘못 쓴 경로는 컴파일에서 걸리지 않는다. `event` 에 `severity` 만 있는 컨텍스트로 `${event::sevrity}` 를 평가하면 `null` 이 출력되고 `diagnose()` 는 빈 배열이다.

이미 정한 것은 다음과 같다.

- 스키마 `ZslSchema` 는 최상위 키의 목록이다. `fields` 가 없으면 하위 키를 모르는 값이다. 완성은 목록이 키 전부라고 약속하지 않는다. [ADR 0036](0036-schema-path-completion.md#스키마)
- `diagnose()` 는 컴파일·검사 오류만 보고하고, `${}` 구간에서 난 오류라면 첫 진단은 `compile()` 이 던지는 오류와 `code`·`span` 이 같다. 입력 길이 초과는 `code` 만 같다. [ADR 0028](0028-diagnostics-api-contract.md) · [ADR 0030](0030-diagnostics-scope-and-inputs.md)
- `attachZsl` 은 내용과 모델이 바뀔 때 진단해 Error 마커를 넣고, 엔진 예외가 나면 그 모델의 마커를 비우고 던진다. [ADR 0035](0035-editor-diagnostic-markers.md)

코드에서 확인한 사실은 다음과 같다.

- 구간별 파싱 결과는 파싱 오류와 검사 오류를 모두 오류로 낸다. 인자 수 오류는 `COUNT` 는 파서에서, `NUM` 은 검사기에서 난다. [템플릿](../../src/template/template.ts)
- `findUniqueNfcKey` 는 부를 때마다 형제 키를 정규화해 비교한다. 일치하는 이름이 둘 나오면 멈추고, 없는 이름을 찾으면 형제 키를 모두 정규화한다. [컨텍스트 조회](../../src/context/lookup.ts)
- 플레이그라운드의 [스키마 생성](../../website/src/playground/schema.ts)은 잘못된 컨텍스트에 `[]` 를 돌려주고, 원시값·`null`·배열에는 `fields` 를 두지 않는다.

## 결정

### 엔진 API

```ts
checkPaths(source: string, schema: ZslSchema | undefined): readonly ZslDiagnostic[]
```

- `ZSL` 인스턴스 메서드다. 다른 메서드처럼 생성자에서 바인딩한다.
- 진단의 `code` 는 `UNKNOWN_PATH_KEY`, `span` 은 처음 없는 키 구간의 원문 범위다. 진단은 원문 순서다.
- `diagnose()` 는 바꾸지 않는다. 경고를 보려면 `checkPaths()` 를 따로 부른다.
- `source` 가 문자열이 아니면 `ZslInvalidSourceTypeError` 를 던진다.
- `source.length` 가 `maxInputLength` 를 넘으면 원문을 읽지 않고 빈 배열을 돌려준다.
- `schema` 가 `undefined` 면 빈 배열이다.
- 읽은 스키마 노드의 형식이 잘못되면 `complete()` 와 같이 `TypeError` 를 던진다.

### 판정 규칙

- 최상위 목록을 포함해 `fields` 배열은 그 위치의 키 전부다. 목록에 없는 키는 없는 키다. 스키마 타입은 바꾸지 않는다.
- `fields` 를 생략한 키 아래는 모름이며 보고하지 않는다. `fields: []` 아래의 키는 모두 없는 키다.
- `checkPaths()` 를 부르거나 `attachZsl` 의 `checkPaths` 를 켜는 쪽은 넘기는 목록이 키 전부라고 선언한다. 값이 없을 수 있는 키도 목록에 적는다.
- 키는 평가와 같이 찾는다. 정확히 같은 이름을 먼저 찾고, 없으면 NFC 로 맞는 이름이 하나일 때 그것을 쓴다. 대소문자를 구분하고, 같은 이름이 여럿이면 처음 것을 쓴다. [ADR 0036](0036-schema-path-completion.md#경로-자리)
- 파싱·검사 오류가 있는 `${}` 구간은 건너뛴다. 다른 구간은 검사한다.
- 모든 정적 경로를 검사한다. `EXIST` 인자, `??` 왼쪽, `EXIST` 로 지킨 분기도 같은 규칙이다.
- 계산 구간 뒤의 키는 보지 않는다. 계산식 안의 경로는 검사한다.
- 없는 키가 있는 경로마다 진단 하나를 낸다. 한 경로에서는 처음 없는 키에서 멈춘다.

### 구현 구조

- 스키마 읽기와 키 찾기를 `src/schema/` 로 옮겨 완성과 `checkPaths()` 가 함께 쓴다.
- `checkPaths()` 한 호출 안에서 읽은 목록마다 이름 `Map` 과 NFC 이름 색인(유일·충돌)을 한 번만 만든다. 색인의 결과는 `findUniqueNfcKey` 와 같아야 한다. 호출 사이에는 남기지 않는다.
- 경로를 찾는 순회는 `checkPaths()` 전용으로 둔다. 명시적 스택을 쓰고, 노드 종류가 빠지면 타입 검사가 실패하게 `never` 확인을 둔다. `checkExpression` 은 바꾸지 않는다.

### monaco 연결

- `AttachZslOptions` 에 `checkPaths?: boolean | undefined` 를 더한다. 켜지 않으면 지금과 같다.
- 켜면 `diagnose()` 의 Error(`8`) 마커에 더해, `getSchema()` 의 결과로 부른 `checkPaths()` 의 진단을 `MarkerSeverity.Warning`(`4`) 마커로 같은 `'zsl'` owner 에 넣는다. `getSchema` 가 없거나 `undefined` 를 돌려주면 경고가 없다.
- `attachZsl` 의 반환값은 `IDisposable & { refresh(): void }` 다. `refresh()` 는 편집 없이 다시 진단해 마커를 갱신한다. 스키마를 바꾼 쪽이 부른다. 해제되었거나 교체된 연결의 `refresh()` 는 아무 일도 하지 않는다.
- 연결 직후의 진단에서 예외가 나면 구독과 마커를 모두 정리하고 호출자에게 던진다. [ADR 0035](0035-editor-diagnostic-markers.md#엔진-예외)
- 연결된 뒤의 갱신(내용 변경, 모델 변경, `refresh()`)에서 `getSchema()` 나 `checkPaths()` 가 예외를 던지면 오류 마커는 넣고 경고 마커는 뺀 뒤 같은 예외를 던진다. `refresh()` 에서는 부른 쪽이 동기로 받는다.
- `getValue()` 와 `diagnose()` 의 예외는 ADR 0035 를 따른다.

### 플레이그라운드

- `checkPaths: true` 로 연결하고, 컨텍스트가 바뀌면 `refresh()` 를 부른다.
- 컨텍스트가 유효하지 않으면 `getSchema()` 가 `undefined` 를 돌려준다.
- 스키마 생성은 원시값과 `null` 에 `fields: []` 를 둔다. 배열은 `fields` 를 생략한다.
- "목록 다루기" 샘플의 컨텍스트에 `alert::tags` 를 더한다.

### 이전 결정과의 관계

- [ADR 0028](0028-diagnostics-api-contract.md)과 [ADR 0030](0030-diagnostics-scope-and-inputs.md)의 `diagnose()` 계약은 그대로다.
- [ADR 0035](0035-editor-diagnostic-markers.md)를 보완한다. 마커 심각도에 Warning 이 더해지고, 연결의 반환값에 `refresh()` 가 더해진다. 연결 뒤의 `getSchema()`·`checkPaths()` 예외는 위의 규칙을 따른다.
- [ADR 0036](0036-schema-path-completion.md)을 보완한다. `checkPaths()` 는 `fields` 목록을 키 전부로 본다. `complete()` 의 동작은 그대로다. `AttachZslOptions` 에 `checkPaths` 가 더해진다.
- ADR 0036 플레이그라운드의 "배열·`null`·원시값은 `fields` 없는 값"과 "파싱 실패나 객체가 아닌 컨텍스트는 빈 스키마"를 위의 플레이그라운드 결정으로 대체한다.
- [ADR 0036 의 스키마](0036-schema-path-completion.md#스키마)에서 "`fields: []` 는 하위 키가 없는 객체다"를 보완한다. 원시값과 `null` 처럼 하위 키가 없는 값에도 `fields: []` 를 쓴다.

### 정하지 않은 것

- `UNKNOWN_PATH_KEY` 진단의 `message` 문구는 구현에서 정한다.

## 근거와 결과

잘못 쓴 키는 컴파일에서 걸리지 않는다. 평가 결과는 키를 쓴 자리에 따라 다르다. 값 조회는 `null` 을, `EXIST` 는 `false` 를, `??` 는 오른쪽 값을 낼 수 있고, 목록 연산이나 뒤의 계산 구간에서는 평가 오류가 날 수 있다. 템플릿은 컴파일되므로 오류가 아니라 경고로 알린다.

`diagnose()` 에 경고를 섞으면 "빈 배열이면 컴파일된다"와 "`${}` 구간의 첫 진단은 `compile()` 오류"가 깨지고 `ZslDiagnostic` 에 심각도를 더해야 한다. 별도 메서드는 두 계약을 그대로 둔다. 대신 오류와 경고를 모두 보려면 템플릿을 두 번 파싱한다.

목록을 키 전부로 보면 타입을 바꾸지 않고 최상위 키의 오타까지 잡는다. 키 일부만 담은 스키마는 거짓 경고를 내고, 최상위 목록은 모름으로 둘 방법이 없다. 닫힘 표시를 새로 두는 방식은 타입이 늘고 최상위 배열에 표시할 자리를 따로 정해야 해 택하지 않는다. Zenius SIEM FE 가 만드는 스키마가 키를 전부 담는지는 이 저장소에서 확인하지 못했다.

목록은 키 전부이므로, 목록에서 찾지 못한 키는 `EXIST` 나 `??` 안에 써도 오타로 본다. 예외를 두면 실제 오타를 숨긴다.

인자 수 오류는 함수에 따라 파서나 검사기에서 난다. 검사 오류 구간까지 보면 `NUM` 은 경고가 나오고 `COUNT` 는 나오지 않는다.

지금 `getSchema` 를 넘기는 쪽은 완성용으로 키 일부만 넘길 수 있다. 옵션으로 켜면 버전을 올려도 그 화면은 그대로다. `attachZsl` 을 다시 부르는 것으로도 갱신할 수 있지만, `refresh()` 는 연결과 핸들을 그대로 두고 갱신 방법을 타입에 드러낸다.

컴파일 오류는 스키마와 무관하게 계산되므로 스키마 쪽 실패가 오류 마커를 지우지 않는다.

Node 26.13.0 에서 16,384자 안의 `${event::f1}` 1,365개를 `diagnose()` 하면 중앙값 0.91ms 다. 키 1,000개 목록을 경로마다 다시 `Map` 으로 만드는 비용은 `readFields` 를 본뜬 코드에서 중앙값 17.6ms 다. 없는 키 1,365개를 `findUniqueNfcKey` 로 찾으면 중앙값 40~42ms, 20개면 0.6ms 다. 그래서 `Map` 과 NFC 색인을 호출 안에서 재사용한다. 색인을 쓴 `checkPaths()` 의 비용은 구현 뒤에 잰다.

## 확인 사례

`S = [{ name: 'event', fields: [{ name: 'severity' }, { name: 'tags' }] }]` 기준이다.

| 입력 또는 동작                                                         | 기대 결과                                |
| ---------------------------------------------------------------------- | ---------------------------------------- |
| `S` 로 `${event::sevrity}`                                             | `UNKNOWN_PATH_KEY` 하나, `[9, 16)`       |
| `S` 로 `${event::severity}`                                            | 빈 배열                                  |
| `S` 로 `${evnt::severity}`                                             | 진단 하나, `[2, 6)`                      |
| `S` 로 `${event::severity::x}`                                         | 빈 배열                                  |
| `[]` 로 `${event::severity}`                                           | 진단 하나, `[2, 7)`                      |
| `undefined` 로 `${event::sevrity}`                                     | 빈 배열                                  |
| `S` 로 `${event::Severity}`                                            | 진단 하나                                |
| 스키마 키가 NFC, 템플릿의 문자열 구간이 NFD                            | 빈 배열                                  |
| `S` 로 `${EXIST(event::asignee)}`                                      | 진단 하나, `[15, 22)`                    |
| `S` 로 `${event::asignee ?? 'x'}`, `${JOIN(event::tagz, ',')}`         | 각각 진단 하나                           |
| `S` 로 `${event::sevrity + event::cont}`                               | `[9, 16)`, `[26, 30)` 두 개              |
| `S` 로 `${event::(event::feild)::x}`                                   | `feild` 의 `[17, 22)` 하나               |
| `S` 로 `${NUM(event::typo, 0)} ${event::sevrity}`                      | 뒤 구간의 `[32, 39)` 하나                |
| 입력 한도를 높인 인스턴스에서 20,000단계 중첩 식의 가장 안쪽에 없는 키 | 진단 하나                                |
| `maxInputLength` 를 넘는 원문                                          | 빈 배열                                  |
| 문자열이 아닌 원문, 형식이 잘못된 스키마                               | `ZslInvalidSourceTypeError`, `TypeError` |
| `checkPaths: true` 로 `${event::sevrity} ${1 +}` 모델에 연결           | Warning 마커와 Error 마커                |
| 스키마를 바꾼 뒤 `refresh()`, 해제 뒤 `refresh()`                      | 마커 갱신, 아무 일도 하지 않음           |
| 연결 뒤 갱신에서 `getSchema()` 예외                                    | Error 마커만 남고 같은 예외를 던진다.    |
| 플레이그라운드에서 `${event::sevrity}` 입력                            | `sevrity` 에 경고 밑줄, hover 에 메시지  |
| 플레이그라운드에서 컨텍스트에 키를 더하거나 뺌                         | 편집 없이 밑줄이 갱신된다.               |
| 플레이그라운드에서 컨텍스트 JSON 을 깨뜨림                             | 경로 경고가 없다.                        |
| 플레이그라운드의 "목록 다루기" 샘플                                    | 경로 경고가 없다.                        |

## 관련 로드맵

- [alpha.9 스키마에 없는 경로](../roadmap/0.2.0-alpha/alpha.9.md)
- [ADR 0028 진단 API 계약](0028-diagnostics-api-contract.md)
- [ADR 0035 에디터 연결과 진단 마커](0035-editor-diagnostic-markers.md)
- [ADR 0036 스키마와 경로 완성](0036-schema-path-completion.md)
