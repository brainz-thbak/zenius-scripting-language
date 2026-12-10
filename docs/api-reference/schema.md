# ZslSchema

[`ZSL.complete()`](complete.md)가 경로 키 후보를 찾는 컨텍스트 키 트리의 타입이다. 패키지에서 `import type`으로 가져온다.

```ts
import type { ZslSchema, ZslSchemaField } from '@rnd2/zsl'
```

```ts
type ZslSchema = readonly ZslSchemaField[]

interface ZslSchemaField {
  readonly name: string
  readonly fields?: ZslSchema | undefined
}
```

## 속성

| 속성     | 타입                     | 설명                                                    |
| -------- | ------------------------ | ------------------------------------------------------- |
| `name`   | `string`                 | 실제 키 문자열. 빈 문자열, 비ASCII, `__proto__`도 키다. |
| `fields` | `ZslSchema \| undefined` | 선택 사항. 이 키 값의 하위 키 목록.                     |

## 설명

스키마는 최상위 컨텍스트 키의 목록이다. 배열 순서가 후보 순서다.

- `fields`가 없으면 하위 키를 모르는 값이다. `fields: []`는 하위 키가 없는 객체다. 둘 다 그 아래에서 후보가 없다.
- 배열 값은 `fields` 없는 값으로 둔다.
- 같은 부모 아래 같은 `name`이 여럿이면 처음 것만 쓴다.
- `complete()`는 최상위 키를 낼 수 있는 피연산자 자리와 `::` 뒤 경로 자리에서 스키마를 검사한다. 검사 범위는 최상위 목록과 경로를 따라 실제로 읽는 하위 목록으로 한정한다. 읽은 목록이 배열이 아니거나, 검사한 필드의 `name`이 문자열이 아니거나, `fields`가 배열도 `undefined`도 아니면 `TypeError`를 던진다.

## 예제

```ts
import type { ZslSchema } from '@rnd2/zsl'

const schema: ZslSchema = [
  { name: 'event', fields: [{ name: 'severity' }, { name: '감시설정명' }] },
  { name: 'tags' },
]
```

## 관련 항목

- [`ZSL.complete()`](complete.md)
- [Monaco Editor 연동](monaco.md#attachzsl)
- [경로 연산자](../path.md)
