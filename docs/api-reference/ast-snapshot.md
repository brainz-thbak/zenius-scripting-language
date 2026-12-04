# Expression.getAstSnapshot()

컴파일된 템플릿 AST의 새 복사본을 반환한다.

```ts
getAstSnapshot(): TemplateAst
```

## 매개변수

없음.

## 반환값

`TemplateAst`. 텍스트 구간과 표현식 구간을 원문 순서대로 담는다. 타입 선언은 이 배열을 읽기 전용으로 제공한다. 반환 타입에 이름을 붙이려면 `ReturnType<Expression['getAstSnapshot']>`을 사용한다.

## 설명

`kind: 'text'`인 구간에는 이스케이프를 처리한 `value`가 담긴다. `kind: 'expression'`인 구간에는 `expression` 노드가 담긴다. 표현식 노드의 `span`은 템플릿 원문에서 0부터 시작하는 UTF-16 범위다. `start`는 포함하고 `end`는 제외한다.

스냅샷을 수정해도 원래 `Expression`의 평가와 다음 스냅샷에는 영향이 없다. 안전 정수 범위를 넘는 소수점 없는 리터럴은 `bigint`로 기록된다. 스냅샷을 JSON으로 직렬화할 때는 `replacer`에서 `bigint` 값을 문자열로 바꿀 수 있다.

단항 `-` 표현식은 `{ kind: 'unary', operator: '-', operand, span }` 노드로 기록된다. 숫자 리터럴 앞의 `-`도 같다. `-1`은 값이 `1`인 `literal` 노드를 `operand`로 가진 `unary` 노드이며, `span`은 `-`의 시작부터 피연산자의 끝까지다. 단항 표현식을 괄호로 감싸면 다른 노드와 같이 `span`에 양쪽 괄호가 포함된다. `${(-1)}`의 `unary` 노드 범위는 `{ start: 2, end: 6 }`이다.

경로는 `{ kind: 'path', segments, span }` 노드로 기록된다. `segments[0]`이 컨텍스트의 최상위 키다. 구간은 `{ kind: 'name', name, span }` 또는 `{ kind: 'computed', expression, span }`이다. 문자열 리터럴과 `true`·`false`·`null` 구간도 `name` 구간이며 `name`에는 키 이름이, `span`에는 따옴표를 포함한 원문 범위가 담긴다. 계산 구간의 `span`은 괄호를 포함한다. 존재 확인은 `{ kind: 'exist', path, span }` 노드이며 `span`은 `EXIST`부터 닫는 괄호까지다. 목록 연산은 `{ kind: 'list', name, path, args, span }` 노드다. `name`은 `'COUNT'`, `'JOIN'`, `'CONTAINS'` 중 하나이고, `args`는 경로를 뺀 나머지 인자다. `COUNT`의 `args`는 빈 배열이고, `JOIN`과 `CONTAINS`의 `args`에는 표현식이 하나 있다. `span`은 구문 이름부터 닫는 괄호까지이고, 목록 연산을 괄호로 감싸면 다른 노드와 같이 바깥 괄호를 포함한다. [경로 연산자](../path.md)

지원하지 않는 표현식 노드를 만나면 [`ZslUnsupportedExpressionNodeError`](error-codes.md#ast-스냅샷-오류)를 던진다.

## 예제

```ts
import { ZSL } from '@zenius/zsl'

const snapshot = new ZSL().compile('값: ${42}').getAstSnapshot()

snapshot[0] // { kind: 'text', value: '값: ' }
snapshot[1]
// {
//   kind: 'expression',
//   expression: { kind: 'literal', value: 42, span: { start: 5, end: 7 } },
// }

const negative = new ZSL().compile('${-1}').getAstSnapshot()

negative[0]
// {
//   kind: 'expression',
//   expression: {
//     kind: 'unary',
//     operator: '-',
//     operand: { kind: 'literal', value: 1, span: { start: 3, end: 4 } },
//     span: { start: 2, end: 4 },
//   },
// }

const exist = new ZSL().compile("${EXIST(event::'source ip')}").getAstSnapshot()

exist[0]
// {
//   kind: 'expression',
//   expression: {
//     kind: 'exist',
//     path: {
//       kind: 'path',
//       segments: [
//         { kind: 'name', name: 'event', span: { start: 8, end: 13 } },
//         { kind: 'name', name: 'source ip', span: { start: 15, end: 26 } },
//       ],
//       span: { start: 8, end: 26 },
//     },
//     span: { start: 2, end: 27 },
//   },
// }
```

## 관련 항목

- [`Expression`](expression.md)
- [`ZslIssue`](zsl-issue.md)
- [리터럴](../language.md#리터럴)
- [단항 `-` 연산자 ADR](../adr/0014-unary-minus-operator.md)
- [경로 연산자 ADR](../adr/0016-context-path-operator.md)
