# 0032 하이라이트 토큰 분류와 표시 규칙

이 ADR 은 [ADR 0026](0026-public-token-contract.md#alpha3-이-정할-것) 이 alpha.3 에 남긴 하이라이트 규칙(이어지는 오류 토큰과 닫히지 않은 `${` 의 표시, 여러 줄 토큰의 분할, 식별자 분류와 semantic token 종류 이름)을 정한다. ADR 0026 의 공개 토큰 계약과 층 나누기 결정은 그대로 유지한다.

## 배경

`ZSL.tokenize()` 는 16개 `ZslTokenKind` 를 원문 기준 UTF-16 오프셋(`span`)으로 낸다. 렉서는 문맥 없이 동작하므로 식별자가 경로 키인지 함수 이름인지 나누지 않으며, 이어지는 `error` 토큰을 합치지 않고, `text` · `string` · `error` 토큰은 여러 줄에 걸칠 수 있다. 오류가 난 `identifier` · `string` · `number` 토큰도 원래 종류를 유지한 채 `error` 필드를 담는다. [ADR 0025](0025-error-tolerant-token-reading.md) · [ADR 0026](0026-public-token-contract.md)

monaco 의 `DocumentSemanticTokensProvider` 는 한 줄을 넘지 않는 비겹침 조각을 `Uint32Array` delta 형식으로 요구한다. 또한 standalone monaco 는 semantic highlighting 비활성 상태나 첫 semantic 결과가 도착하기 전에는 Monarch 토크나이저의 결과를 보여 준다. 편집 직후 새 semantic 결과를 기다리는 동안(기본 최소 300ms)에는 기존 semantic 토큰 범위를 편집에 맞춰 옮겨 그 색을 유지하고, semantic 색이 없는 범위에는 Monarch 색이 보인다. 새 semantic tokens 가 도착하면 해당 구간의 스타일을 덮는다. [호출 이름 모듈](../../src/callable-names.ts)은 [내장 함수 등록](../../src/functions/functions.ts)의 `FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE`와 전용 구문 `EXIST`, `COUNT`, `JOIN`, `CONTAINS`의 이름을 함께 판정한다.

## 결정

### semantic token legend

`tokenModifiers` 는 빈 배열 `[]` 로 두고, `tokenTypes` 는 다음 11개 이름과 순서를 고정한다.

| 인덱스 | 이름            | 적용 대상                                                             |
| ------ | --------------- | --------------------------------------------------------------------- |
| 0      | `text`          | 일반 텍스트 (`text`)                                                  |
| 1      | `delimiter.zsl` | 닫힌 `${` (`templateOpen`, `terminated: true`) 와 닫는 `}`            |
| 2      | `variable`      | 경로 첫 구간과 분류되지 않은 식별자                                   |
| 3      | `property`      | `::` 바로 뒤에 붙은 이름 키                                           |
| 4      | `function`      | 등록 함수와 전용 구문 이름                                            |
| 5      | `string`        | 문자열 리터럴 (`::` 옆 문자열 키 포함)                                |
| 6      | `number`        | 숫자 리터럴                                                           |
| 7      | `keyword`       | 경로 밖의 `true`, `false`, `null`                                     |
| 8      | `operator`      | 이항·단항 연산자(`operator`), `?`(`question`), `:`(`colon`), `::`     |
| 9      | `delimiter`     | 괄호(`leftParen`, `rightParen`), 쉼표(`comma`)                        |
| 10     | `invalid`       | `error` 토큰과 닫히지 않은 `${` (`templateOpen`, `terminated: false`) |

`delimiter.zsl` 의 점 표기는 monaco 테마 규칙 이름의 일부이며 modifier 비트는 항상 `0` 이다.

### 식별자와 경로·함수 분류

두 토큰의 맞닿음은 `attached(a, b) = (a.span.end === b.span.start)` 로 판정한다. 토큰 배열의 `i` 번째 토큰 `token` 에 대해 앞 토큰 `prev = tokens[i - 1]`, 뒤 토큰 `next = tokens[i + 1]` 로 다음 순서로 분류한다.

1. `token.kind` 가 `'identifier'` · `'boolean'` · `'null'` 이면 경로 키 여부를 먼저 확인한다.
   - `prev?.kind === 'pathSeparator' && attached(prev, token)` 이면 `property` 다. 앞뒤가 모두 `::` 에 붙은 중간 구간(`a::b::c` 의 `b`)도 `property` 가 우선한다. `event::FORMAT_NUM`, `event::true` 도 `property` 다.
   - 그렇지 않고 `next?.kind === 'pathSeparator' && attached(token, next)` 이면 `variable` 이다(`event::severity` 의 `event`, `true::a` 의 `true`).
2. 위 경로 규칙에 해당하지 않는 `boolean` · `null` 은 `keyword` 다.
3. 위 경로 규칙에 해당하지 않는 `identifier` 는 `next?.kind === 'leftParen'` 이고 원문 이름 `source.slice(token.span.start, token.span.end)` 이 호출 가능한 이름 집합에 속하면 `function` 이다. `tokenize()` 가 공백 토큰을 내지 않으므로 이름과 `(` 사이의 공백·줄바꿈(`FORMAT_NUM\n(1)`)도 자연스럽게 허용된다. 그 밖의 모든 `identifier`(미등록 `UNKNOWN(1)`, 대소문자가 다른 `num(1)`, 작성 중인 `${FOR` 포함)는 `variable` 이다.
4. `string` 토큰은 `::` 바로 앞뒤에 붙어 있어도(`event::'감시설정명'`) `string` 을 유지한다.
5. 등록 함수(`FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE`)와 전용 구문(`EXIST`, `COUNT`, `JOIN`, `CONTAINS`) 이름은 엔진 내부 공유 모듈 하나에서 읽는다. 파서와 monaco 어댑터가 같은 원본을 참조한다. 공개 API 는 늘리지 않으며 공개 여부는 alpha.7·8 에서 정한다.

### 오류 표시

- 종류가 `error` 인 토큰이 원문에서 맞닿아 있으면(`prev.kind === 'error' && curr.kind === 'error' && prev.span.end === curr.span.start`) 표시용 `invalid` 범위 하나로 합친다. 공백이나 줄바꿈, 다른 토큰이 끼어 있으면 합치지 않는다.
- 닫히지 않은 `${` (`templateOpen` 이고 `terminated === false`) 는 그 `${` 범위만 `invalid` 로 칠하고, 뒤의 원문 토큰은 원래 분류대로 칠한다. 닫히지 않은 `${` 는 뒤에 `error` 토큰이 바로 붙더라도 별도 범위로 유지한다.
- `error` 필드가 있는 비-`error` 토큰(`identifier`, `string`, `number` 등)은 원래 분류 색을 유지한다. 예를 들어 `'a\qb'` 는 `string`, `1.` · `14.\u0301` 은 `number`, `${한글}` 의 각 글자는 `variable` 이다. 정확한 오류 위치는 alpha.5 의 진단 밑줄이 보여 준다.
- 색칠 범위는 언제나 `token.span` 이다. `token.error.span` 은 사용하지 않는다.

### 여러 줄 분할과 delta 인코딩

- 모델 원문은 인자 없이 `model.getValue()` 로 한 번 읽어 `zsl.tokenize(source)` 에 넘긴다. 줄바꿈 형식이나 BOM 을 변환하지 않아야 `model.getPositionAt` 의 오프셋과 일치한다.
- 분류와 연속 `error` 병합을 마친 각 반열린 범위 `[start, end)` 에 대해 `first = model.getPositionAt(start)`, `last = model.getPositionAt(end)` 를 구하고, `line = first.lineNumber` 부터 `last.lineNumber` 까지 순회한다.
  - 각 줄의 최대 열 `maxColumn = model.getLineMaxColumn(line)` 을 구한다.
  - `startColumn = line === first.lineNumber ? Math.min(first.column, maxColumn) : 1`
  - `endColumn = line === last.lineNumber ? Math.min(last.column, maxColumn) : maxColumn`
  - `length = endColumn - startColumn` 이 `0` 이하인 빈 조각(빈 줄, 줄바꿈만 걸친 끝 조각)은 내지 않는다.
- 살아남은 조각을 0 기준 줄·열(`row = line - 1`, `col = startColumn - 1`)로 바꾸어 monaco delta 형식 `Uint32Array` 에 토큰당 5개 값 `[deltaLine, deltaStart, length, tokenTypeIndex, 0]` 으로 채운다. 첫 조각 앞의 기준은 `(0, 0)` 이며, 같은 줄(`deltaLine === 0`)에서는 `deltaStart = col - prevCol`, 새 줄(`deltaLine > 0`)에서는 `deltaStart = col` 이다.
- 요청마다 문서 전체 결과만 낸다(`resultId` 생략, 증분 편집 미사용). `releaseDocumentSemanticTokens` 는 빈 메서드로 둔다.

### Monarch 토크나이저

- Monarch 토크나이저는 일반 텍스트(`text`)와 `${` · `}` 경계(`delimiter.zsl`)만 칠한다. `tokenPostfix: ''` 로 두어 semantic token legend 와 같은 테마 규칙 이름(`text`, `delimiter.zsl`)을 쓴다. `defaultToken` 은 `''` 다.
- `root` 상태에서 연속 역슬래시는 쌍을 모두 소비한 뒤 남은 역슬래시 하나가 있으면 바로 뒤의 `${` 까지 일반 텍스트(`text`)로 소비한다. 짝수 개의 역슬래시 뒤에 오는 `${` 는 `delimiter.zsl` 로 칠하고 `@expression` 상태로 들어간다.
- `@expression` 상태에서는 작은따옴표·큰따옴표 문자열 상태(`'`, `"`)로 들어가 문자열 안의 `}` 에서 표현식 구간을 닫지 않는다. 문자열 상태는 줄 사이에도 유지되며, `/\\./` 로 이스케이프를 건너뛰고 줄 끝의 단독 `/\\/` 는 다음 줄 첫 글자를 이스케이프하지 않는다. 이는 엔진의 구간 나누기·문자열 스캐너와 같은 경계 규칙이다. [템플릿 구간 나누기](../../src/template/segments.ts) · [문자열 스캐너](../../src/lexer/quoted-string.ts)
- 표현식 내부 글자(문자열 포함)는 `''`(기본색)로 낸다. 닫는 `}` 는 `delimiter.zsl` 로 칠하고 `@root` 로 돌아간다.
- monaco 는 길이가 `editor.maxTokenizationLineLength`(기본 20,000 UTF-16 코드 단위) 이상인 줄에서 Monarch 토큰화를 건너뛴다. 그 줄의 경계가 표시되지 않고 다음 줄은 건너뛴 줄 앞의 상태에서 시작하므로 이후 경계 표시도 어긋날 수 있다.
- semantic highlighting 이 켜지면 semantic tokens 가 해당 위치의 Monarch 결과를 덮는다.

## 근거와 결과

`text` 를 semantic token legend 에 포함하지 않는 방식도 검토했다. `text` 를 빼면 데이터 크기가 줄지만, Monarch 와 엔진의 경계가 어긋난 구간에 Monarch 색이 그대로 남는다. `text` 를 포함하면 semantic tokens 가 템플릿 전체의 색을 일관되게 덮는다. 또한 `vs` · `vs-dark` 의 표준 이름(`string`, `number`, `keyword`, `variable`, `invalid`)을 재사용하면서 `${` · `}` 만 `delimiter.zsl` 로 분리해 괄호·쉼표(`delimiter`)와 구분해 칠할 수 있게 했다.

`tokenModifiers` 에 `invalid` 나 `defaultLibrary` 를 두는 방식은 standalone monaco 가 `[type, ...modifiers].join('.')` 으로 테마 규칙을 찾기 때문에 조합마다 규칙을 따로 적어야 하는 부담이 있다. `tokenModifiers: []` 로 단순하게 시작하고, 필요하면 이후 버전에서 추가해도 기존 `type` 규칙은 접두사 매칭으로 깨지지 않는다.

전용 구문(`EXIST`, `COUNT`, `JOIN`, `CONTAINS`)을 `keyword` 로 칠하는 대안도 검토했다. 그러나 템플릿 작성자 입장에서는 모두 `이름(인자...)` 호출 형태이고, alpha.7 의 완성 표도 등록 함수와 전용 구문을 호출 가능한 이름 하나로 다룬다. `function` 으로 통일하면 호출 구문의 일관성이 유지된다. [alpha.7 로드맵](../roadmap/0.2.0-alpha/alpha.7.md)

호출 가능한 이름 목록을 monaco 어댑터에 문자열로 복제하거나 지금 공개 API 로 내보내는 대안도 검토했다. 복제하면 함수가 추가될 때 어긋날 수 있고, 지금 공개하면 alpha.8 에서 인자 이름과 설명까지 담을 공개 표 계약을 미리 굳히게 된다. [연산자 표](../../src/operators.ts)처럼 엔진 내부 공유 모듈 하나를 두면 파서와 monaco 어댑터가 같은 원본을 쓰고 공개 API 변경도 없다. [alpha.8 로드맵](../roadmap/0.2.0-alpha/alpha.8.md)

오류가 붙은 `string` · `number` · `identifier` 토큰을 `invalid` 로 칠하거나 `error.span` 만 분할해 칠하는 대안도 검토했다. 전체를 `invalid` 로 덮으면 `'a\qb'` 나 `1.` 을 입력하는 동안 리터럴 색을 잃는다. `error.span` 은 `"${\u0600'a}b'}"` 처럼 `token.span` 밖으로 나가 다음 토큰과 겹칠 수 있어 분할 시 클램핑과 비겹침 보장이 복잡해진다. 원래 분류 색과 `token.span` 을 유지하고 정확한 오류 위치는 alpha.5 의 진단 밑줄에 맡기면 하이라이트 규칙이 단순하고 입력 중 가독성도 지킨다. [alpha.5 로드맵](../roadmap/0.2.0-alpha/alpha.5.md)

닫히지 않은 `${` 뒤의 원문 전체를 `invalid` 로 덮으면 `${FORMAT_NUM(event::` 를 작성하는 동안 경로와 함수 색이 사라진다. 여는 `${` 만 `invalid` 로 표시하면 닫히지 않았음을 드러내면서도 작성 중인 표현식의 하이라이트를 유지한다.

문자열 상태를 빼고 `${` · `}` 만 찾는 최소 Monarch 도 검토했다. 구현은 더 짧지만 첫 semantic tokens 가 반영되기 전, 편집 직후 semantic 색이 없는 구간(최소 300ms), 또는 비활성 상태에서 `${'}'} 뒤` 의 안쪽 `}` 가 표현식을 닫아 색이 깜빡인다. 작은따옴표·큰따옴표 상태를 두면 몇 줄의 규칙으로 문자열 안 `}` 의 경계 오차까지 없앤다.

문서 전체 결과 대신 증분 편집(`SemanticTokensEdits`)을 내는 방식은 상태 추적 복잡도가 크다. ZSL 템플릿의 기본 입력 한도는 16,384 UTF-16 코드 단위로 작으므로 문서 전체 결과로 충분하다.

## 확인 사례

좌표는 1 기준 `줄:열+길이` 다.

| 입력 (JavaScript 문자열 표기)        | 기대 결과                                                                                                             |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `'${a\n+\n1}'`                       | `1:1+2 delimiter.zsl`, `1:3+1 variable`, `2:1+1 operator`, `3:1+1 number`, `3:2+1 delimiter.zsl`                      |
| `'알림: ${event::severity}'`         | `1:1+4 text`, `1:5+2 delimiter.zsl`, `1:7+5 variable`, `1:12+2 operator`, `1:14+8 property`, `1:22+1 delimiter.zsl`   |
| `'${FORMAT_NUM(1)} ${UNKNOWN(1)}'`   | `FORMAT_NUM` 은 `1:3+10 function`, `UNKNOWN` 은 `1:20+7 variable`                                                     |
| `'${EXIST(event::tags)}'`            | `EXIST` 는 `1:3+5 function`, `event` 는 `1:9+5 variable`, `tags` 는 `1:16+4 property`                                 |
| `'${event::FORMAT_NUM}'`             | `FORMAT_NUM` 은 `1:10+10 property` (`::` 뒤 경로 키 우선)                                                             |
| `"${event::'감시설정명'}"`           | `'감시설정명'` 은 `1:10+7 string`                                                                                     |
| `'${event::true} ${true}'`           | 앞 `true` 는 `1:10+4 property`, 뒤 `true` 는 `1:18+4 keyword`                                                         |
| `'${event::'`                        | `1:1+2 invalid`, `1:3+5 variable`, `1:8+2 operator`                                                                   |
| `'${1 @@ @ 2}'`                      | `@@` 는 `1:5+2 invalid` 하나로 병합, 공백 뒤 `@` 는 `1:8+1 invalid` 로 분리                                           |
| `"${'a\\qb' + 1}"` · `'${한글}'`     | `'a\qb'` 는 `1:3+6 string`, `한` · `글` 은 각각 `1:3+1 variable` · `1:4+1 variable` (원래 분류 유지)                  |
| `"${'a\n\nb'}"`                      | `1:1+2 delimiter.zsl`, `1:3+2 string`, `3:1+2 string`, `3:3+1 delimiter.zsl` (빈 2행 생략, `deltaLine = 2`)           |
| Monarch `'a \\${b}'` · `"${'}'} 뒤"` | `'a \\${b}'` 는 `1:1+7 text`, `"${'}'} 뒤"` 는 `1:1+2 delimiter.zsl`, `1:3+3 ''`, `1:6+1 delimiter.zsl`, `1:7+2 text` |

## 관련 로드맵

- [alpha.3 `@rnd2/zsl/monaco` 와 하이라이트](../roadmap/0.2.0-alpha/alpha.3.md)
- [alpha.5 오류 밑줄](../roadmap/0.2.0-alpha/alpha.5.md)
- [alpha.7 함수 이름 완성](../roadmap/0.2.0-alpha/alpha.7.md)
- [alpha.8 함수 시그니처](../roadmap/0.2.0-alpha/alpha.8.md)
- [ADR 0031 monaco 하위 진입점과 언어 등록](0031-monaco-entry-and-language-registration.md)
