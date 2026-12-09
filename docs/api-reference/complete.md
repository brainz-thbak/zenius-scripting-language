# ZSL.complete()

커서 앞 경로의 하위 키를 스키마에서 찾아 완성 후보와 바꿀 원문 범위를 돌려준다.

```ts
complete(
  source: string,
  offset: number,
  options?: ZslCompleteOptions,
): ZslCompletion

interface ZslCompleteOptions {
  readonly schema?: ZslSchema | undefined
}

interface ZslCompletion {
  readonly span: { readonly start: number; readonly end: number }
  readonly items: readonly ZslCompletionItem[]
}

interface ZslCompletionItem {
  readonly kind: 'pathKey'
  readonly text: string
  readonly key: string
}
```

## 매개변수

| 이름      | 타입                 | 설명                                                                     |
| --------- | -------------------- | ------------------------------------------------------------------------ |
| `source`  | `string`             | 일반 텍스트와 선택적인 `${...}` 표현식 구간을 담은 원문.                 |
| `offset`  | `number`             | 커서 위치. 원문에서 0부터 시작하는 UTF-16 오프셋이다.                    |
| `options` | `ZslCompleteOptions` | 선택 사항. `schema`에 컨텍스트 키 트리([`ZslSchema`](schema.md))를 둔다. |

## 반환값

`ZslCompletion`. 모든 후보가 같은 `span`을 바꾼다.

| 속성        | 설명                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------- |
| `span`      | 후보가 바꿀 원문 범위. UTF-16 반개구간이고 `span.start ≤ offset ≤ span.end`다. 후보가 없으면 `[offset, offset)`이다. |
| `items`     | 후보 배열. 스키마 순서를 따른다.                                                                                     |
| `item.kind` | `'pathKey'`. 경로 구간의 키 후보다.                                                                                  |
| `item.text` | `span` 자리에 넣을 원문. 필요하면 따옴표로 감싸고 이스케이프한다.                                                    |
| `item.key`  | 따옴표와 이스케이프가 없는 스키마 키.                                                                                |

## 설명

`ZSL` 생성자에서 인스턴스에 바인딩하므로 콜백으로 바로 전달할 수 있다. 원문 길이가 인스턴스의 `maxInputLength`를 넘으면 원문을 읽지 않고 빈 결과를 돌려준다. 스키마가 없거나, 커서가 경로 자리가 아니거나, 맞는 키가 없으면 빈 결과다. 표현식을 입력하는 중에도 아래 조건을 만족하면 후보를 낸다.

| 조건                                                                   | 오류                        |
| ---------------------------------------------------------------------- | --------------------------- |
| `source`가 문자열이 아니다.                                            | `ZslInvalidSourceTypeError` |
| `offset`이 `0` 이상 `source.length` 이하의 정수가 아니다.              | `RangeError`                |
| `options`가 `undefined`가 아니며 객체가 아니거나 `null` 또는 배열이다. | `TypeError`                 |
| 경로를 따라 읽은 스키마 노드의 모양이 맞지 않는다.                     | `TypeError`                 |

### 경로 자리

커서가 다음을 모두 만족할 때만 후보를 낸다.

1. 템플릿 표현식 안에 있다. `${` 바로 뒤부터 대응하는 `}` 앞까지, 닫히지 않았으면 원문 끝까지다.
2. `::` 바로 뒤에 있거나, `::`에 붙은 편집 중 구간 위에 있다. 식별자, `true`·`false`·`null` 토큰이 맞닿으면 한 구간으로 본다. 여는 따옴표 뒤에서는 문자열 토큰 하나를 편집한다. 편집 중 구간이나 `::` 바로 뒤 커서의 오른쪽에 `number`·`error`·`string`·`leftParen` 토큰이 붙으면 후보가 없다. 문자열 토큰 전체를 바꿀 때는 바로 뒤에 `identifier`·`boolean`·`null` 토큰이 붙어도 후보가 없다. 문자열을 커서까지만 바꿀 때는 토큰 뒤를 검사하지 않는다. 커서가 `::` 두 글자 사이면 후보가 없다.
3. `::` 앞의 구간들이 맞닿아 이어진 정적 구간(식별자, `true`·`false`·`null`, 닫힌 문자열)이다. `)::`처럼 앞이 괄호로 감싼 계산 구간이면 후보가 없다.
4. 첫 구간 바로 앞이 표현식 시작, `(`, `,`, 연산자, `?`, `:` 중 하나다.
5. 구간과 `::` 사이에 공백이 없다.

앞 구간은 스키마에서 차례로 찾는다. 문자열 구간은 이스케이프를 풀어 키로 쓴다. 정확히 같은 이름을 먼저 찾고, 없으면 NFC로 맞는 이름이 하나일 때 그것을 쓴다. 컨텍스트 조회와 같은 규칙이다. 앞 키를 찾지 못하거나 하위 키가 없으면 후보가 없다. 첫 구간(최상위 키)은 완성하지 않는다. [경로 연산자](../path.md)

### 교체 범위

| 커서 자리                                                       | `span`                                                           |
| --------------------------------------------------------------- | ---------------------------------------------------------------- |
| `::` 바로 뒤, 붙은 구간 없음                                    | `[offset, offset)`                                               |
| 식별자, `true`·`false`·`null` 구간 위                           | 구간 전체. `${event::se\|v}`는 `[9, 12)`                         |
| 닫힌 문자열 안(여는 따옴표 뒤, 닫는 따옴표 앞)                  | 문자열 토큰 전체. `${event::'감\|시'}`는 `[9, 13)`               |
| 닫힌 문자열 안, 커서 뒤 토큰 부분에 `}`·`${`·줄바꿈(LF 또는 CR) | 여는 따옴표부터 커서까지. `${event::'se\|} a ${'t'}`는 `[9, 12)` |
| 닫히지 않은 문자열 안                                           | 여는 따옴표부터 커서까지. `${event::'감\|}`는 `[9, 11)`          |

- 닫힌 문자열의 닫는 따옴표 뒤는 끝난 구간이라 후보가 없다.
- `::` 바로 뒤 커서의 오른쪽에 공백을 건너 다른 토큰이 있어도 `[offset, offset)`에 넣는다.
- 여는 따옴표부터 커서까지에 줄바꿈, 쓸 수 없는 문자나 이스케이프가 있거나 끝에 완성되지 않은 이스케이프가 있으면 후보가 없다. 커서 뒤의 문자열 오류는 후보를 막지 않는다. 커서까지만 바꾸면 뒤 원문은 남고, 토큰 전체를 바꾸면 오류가 있는 부분도 함께 교체한다.

### 접두사와 넣을 원문

- 접두사는 `span.start`부터 커서까지다. 문자열이면 여는 따옴표를 떼고 이스케이프를 푼다.
- 키와 접두사를 대소문자를 무시한 앞부분 일치로 거른다. 접두사는 정규화하지 않는다.
- 따옴표 없이 편집 중이면 키가 `/^[A-Za-z_][A-Za-z0-9_]*$/`일 때 그대로 넣는다. `true`·`false`·`null`도 그대로 넣는다. 그 밖의 키는 작은따옴표로 감싼다.
- 따옴표로 시작했으면 그 따옴표로 모든 키를 감싼다.
- 감쌀 때 `\`는 `\\`, 감싼 따옴표는 `\'` 또는 `\"`, LF·CR·탭은 `\n`·`\r`·`\t`로 쓴다.
- 나머지 U+0000~U+001F가 든 키는 후보에서 뺀다.

## 예제

```ts
import { ZSL, type ZslSchema } from '@rnd2/zsl'

const { complete } = new ZSL()
const schema: ZslSchema = [
  { name: 'event', fields: [{ name: 'severity' }, { name: '감시설정명' }] },
]

complete('${event::', 9, { schema })
// {
//   span: { start: 9, end: 9 },
//   items: [
//     { kind: 'pathKey', text: 'severity', key: 'severity' },
//     { kind: 'pathKey', text: "'감시설정명'", key: '감시설정명' },
//   ],
// }

complete("${event::'감", 11, { schema })
// { span: { start: 9, end: 11 }, items: [{ kind: 'pathKey', text: "'감시설정명'", key: '감시설정명' }] }

complete('${event::SEV', 12, { schema }).items.map(({ text }) => text) // ['severity']
complete('${eve', 5, { schema }).items // []
```

## 관련 항목

- [`ZSL`](zsl.md)
- [`ZslSchema`](schema.md)
- [Monaco Editor 연동](monaco.md#attachzsl)
- [경로 연산자](../path.md)
