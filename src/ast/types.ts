import type { BinaryOperator, UnaryOperator } from '../operators.js'

export type {
  ArithmeticOperator,
  BinaryOperator,
  EqualityOperator,
  OrderingOperator,
  UnaryOperator,
} from '../operators.js'

export interface SourceSpan {
  readonly start: number
  readonly end: number
}

export type NumericValue = number | bigint

export type LiteralValue = string | NumericValue | boolean | null

interface LiteralAst {
  readonly kind: 'literal'
  readonly value: LiteralValue
  readonly span: SourceSpan
}

interface UnaryAst {
  readonly kind: 'unary'
  readonly operator: UnaryOperator
  readonly operand: ExpressionAst
  readonly span: SourceSpan
}

interface BinaryAst {
  readonly kind: 'binary'
  readonly operator: BinaryOperator
  readonly left: ExpressionAst
  readonly right: ExpressionAst
  readonly span: SourceSpan
}

interface ConditionalAst {
  readonly kind: 'conditional'
  readonly condition: ExpressionAst
  readonly whenTrue: ExpressionAst
  readonly whenFalse: ExpressionAst
  readonly span: SourceSpan
}

export interface CallAst {
  readonly kind: 'call'
  readonly name: string
  readonly args: readonly ExpressionAst[]
  readonly span: SourceSpan
}

export type PathSegmentAst =
  | {
      readonly kind: 'name'
      readonly name: string
      readonly span: SourceSpan
    }
  | {
      readonly kind: 'computed'
      readonly expression: ExpressionAst
      readonly span: SourceSpan
    }

// segments[0]은 컨텍스트의 최상위 키다. 파서는 구간이 두 개 이상인 경로만 만든다.
export interface PathAst {
  readonly kind: 'path'
  readonly segments: readonly PathSegmentAst[]
  readonly span: SourceSpan
}

interface ExistAst {
  readonly kind: 'exist'
  readonly path: PathAst
  readonly span: SourceSpan
}

// args는 경로를 뺀 나머지 인자다. 파서는 이름마다 정해진 인자 수의 노드만 만든다.
export type ListAst =
  | {
      readonly kind: 'list'
      readonly name: 'COUNT'
      readonly path: PathAst
      readonly args: readonly []
      readonly span: SourceSpan
    }
  | {
      readonly kind: 'list'
      readonly name: 'JOIN' | 'CONTAINS'
      readonly path: PathAst
      readonly args: readonly [ExpressionAst]
      readonly span: SourceSpan
    }

export type ExpressionAst =
  | LiteralAst
  | UnaryAst
  | BinaryAst
  | ConditionalAst
  | CallAst
  | PathAst
  | ExistAst
  | ListAst

export type TemplatePart =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'expression'; readonly expression: ExpressionAst }

export type TemplateAst = readonly TemplatePart[]
