import type {
  BinaryOperator,
  ExpressionAst,
  ListAst,
  PathAst,
  PathSegmentAst,
  SourceSpan,
  UnaryOperator,
} from '../ast/index.js'
import {
  ZslConsecutiveUnaryOperatorError,
  ZslExpectedArgumentDelimiterError,
  ZslExpectedPathArgumentError,
  ZslExpectedPathSegmentError,
  ZslInvalidArgumentCountError,
  ZslMissingCallOpeningParenError,
  ZslMissingConditionalColonError,
  ZslMissingGroupClosingParenError,
  ZslMissingOperandError,
  ZslTrailingTokenError,
  ZslUnknownFunctionError,
} from '../exception/index.js'
import { builtinFunctions } from '../functions/functions.js'
import { type Token, readToken } from '../lexer/index.js'
import { binaryOperatorPrecedence } from '../operators.js'

interface PendingCall {
  readonly kind: 'call'
  readonly name: string
  readonly start: number
  readonly args: ExpressionAst[]
}

// EXIST와 목록 연산은 등록 함수가 아니다. 첫 인자로 경로 하나를 받고 그 경로를 값으로 평가하지 않는 전용 구문이다.
const existKeyword = 'EXIST'
const listOperationNames: ReadonlySet<string> = new Set<ListAst['name']>([
  'COUNT',
  'JOIN',
  'CONTAINS',
])

interface PendingPath {
  readonly start: number
  readonly segments: PathSegmentAst[]
}

type PendingExpression =
  | { readonly kind: 'group'; readonly start: number }
  | PendingCall
  | {
      readonly kind: 'pathKey'
      readonly path: PendingPath
      readonly start: number
    }
  | {
      readonly kind: 'unary'
      readonly operator: UnaryOperator
      readonly start: number
    }
  | {
      readonly kind: 'binary'
      readonly operator: BinaryOperator
      readonly left: ExpressionAst
    }
  | {
      readonly kind: 'awaitingColon'
      readonly condition: ExpressionAst
    }
  | {
      readonly kind: 'awaitingFalseBranch'
      readonly condition: ExpressionAst
      readonly whenTrue: ExpressionAst
    }

export function parseExpression(
  source: string,
  { start, end }: SourceSpan = { start: 0, end: source.length },
): ExpressionAst {
  const pending: PendingExpression[] = []
  let offset = start
  let expression: ExpressionAst | undefined

  const peekToken = () => readToken(source, offset, end)
  const readNextToken = () => {
    const token = peekToken()
    offset = token.span.end
    return token
  }

  // 경로를 이어 읽는다. 계산 구간을 만나면 그 표현식을 읽도록 pathKey를 쌓고 undefined를 돌려준다.
  const continuePath = (path: PendingPath): PathAst | undefined => {
    while (peekToken().kind === 'pathSeparator') {
      const separator = readNextToken()
      if (separator.span.start !== path.segments.at(-1)?.span.end) {
        throw new ZslExpectedPathSegmentError(separator.span)
      }
      const token = readNextToken()
      if (token.kind === 'eof' || token.span.start !== separator.span.end) {
        throw new ZslExpectedPathSegmentError(separator.span)
      }
      const segment = toNameSegment(token)
      if (segment !== undefined) {
        path.segments.push(segment)
        continue
      }
      if (token.kind === 'leftParen') {
        pending.push({ kind: 'pathKey', path, start: token.span.start })
        return undefined
      }
      throw new ZslExpectedPathSegmentError(token.span)
    }
    const last = path.segments[path.segments.length - 1]
    return {
      kind: 'path',
      segments: path.segments,
      span: { start: path.start, end: last.span.end },
    }
  }

  while (true) {
    const token = readNextToken()
    if (expression === undefined) {
      switch (token.kind) {
        case 'leftParen':
          pending.push({ kind: 'group', start: token.span.start })
          continue
        case 'identifier': {
          if (peekToken().kind === 'pathSeparator') {
            expression = continuePath({
              start: token.span.start,
              segments: [{ kind: 'name', name: token.name, span: token.span }],
            })
            continue
          }
          const open = readNextToken()
          if (open.kind !== 'leftParen') {
            throw new ZslMissingCallOpeningParenError(token.span)
          }
          if (
            token.name !== existKeyword &&
            !listOperationNames.has(token.name) &&
            !builtinFunctions.has(token.name)
          ) {
            throw new ZslUnknownFunctionError(token.name, token.span)
          }
          pending.push({
            kind: 'call',
            name: token.name,
            start: token.span.start,
            args: [],
          })
          continue
        }
        case 'literal': {
          const segment = toNameSegment(token)
          if (segment !== undefined && peekToken().kind === 'pathSeparator') {
            expression = continuePath({
              start: token.span.start,
              segments: [segment],
            })
            continue
          }
          expression = { kind: 'literal', value: token.value, span: token.span }
          continue
        }
        case 'operator':
          if (token.operator !== '-') {
            throw new ZslMissingOperandError(token.span)
          }
          if (pending.at(-1)?.kind === 'unary') {
            throw new ZslConsecutiveUnaryOperatorError(token.span)
          }
          pending.push({
            kind: 'unary',
            operator: token.operator,
            start: token.span.start,
          })
          continue
        case 'rightParen':
          // 피연산자를 기다리는 중에도 닫는 괄호는 빈 호출을 닫을 수 있다.
          break
        default:
          throw new ZslMissingOperandError(token.span)
      }
    } else {
      expression = reduceOperators(pending, expression, token)
      switch (token.kind) {
        case 'operator':
          pending.push({
            kind: 'binary',
            operator: token.operator,
            left: expression,
          })
          expression = undefined
          continue
        case 'question':
          pending.push({ kind: 'awaitingColon', condition: expression })
          expression = undefined
          continue
      }
    }

    const frame = pending.at(-1)
    if (frame?.kind === 'call') {
      if (token.kind !== 'comma' && token.kind !== 'rightParen') {
        throw new ZslExpectedArgumentDelimiterError(token.span)
      }
      if (expression !== undefined) {
        frame.args.push(expression)
      } else if (frame.args.length > 0) {
        throw new ZslMissingOperandError(token.span)
      }
      if (token.kind === 'comma') {
        expression = undefined
        continue
      }
      pending.pop()
      const span = { start: frame.start, end: token.span.end }
      if (frame.name === existKeyword) {
        expression = toExist(frame.args, span)
      } else if (isListOperationName(frame.name)) {
        expression = toList(frame.name, frame.args, span)
      } else {
        expression = { kind: 'call', name: frame.name, args: frame.args, span }
      }
      continue
    }
    if (expression === undefined) {
      throw new ZslMissingOperandError(token.span)
    }

    if (frame?.kind === 'pathKey') {
      if (token.kind !== 'rightParen') {
        throw new ZslMissingGroupClosingParenError(token.span)
      }
      pending.pop()
      frame.path.segments.push({
        kind: 'computed',
        expression,
        span: { start: frame.start, end: token.span.end },
      })
      expression = continuePath(frame.path)
      continue
    }

    if (frame?.kind === 'group') {
      if (token.kind !== 'rightParen') {
        throw new ZslMissingGroupClosingParenError(token.span)
      }
      pending.pop()
      expression = {
        ...expression,
        span: { start: frame.start, end: token.span.end },
      }
      continue
    }
    if (frame?.kind === 'awaitingColon') {
      if (token.kind !== 'colon') {
        throw new ZslMissingConditionalColonError(token.span)
      }
      pending[pending.length - 1] = {
        kind: 'awaitingFalseBranch',
        condition: frame.condition,
        whenTrue: expression,
      }
      expression = undefined
      continue
    }

    if (token.kind === 'eof') {
      return expression
    }
    throw new ZslTrailingTokenError(token.span)
  }
}

// 경로 구간 자리의 true, false, null은 같은 이름의 키다.
function toNameSegment(token: Token): PathSegmentAst | undefined {
  if (token.kind === 'identifier') {
    return { kind: 'name', name: token.name, span: token.span }
  }
  if (
    token.kind === 'literal' &&
    typeof token.value !== 'number' &&
    typeof token.value !== 'bigint'
  ) {
    return { kind: 'name', name: String(token.value), span: token.span }
  }
  return undefined
}

function toExist(
  args: readonly ExpressionAst[],
  span: SourceSpan,
): ExpressionAst {
  const [path, extra] = args
  if (path === undefined) {
    throw new ZslExpectedPathArgumentError(span)
  }
  requireBarePath(path)
  if (extra !== undefined) {
    throw new ZslExpectedPathArgumentError(extra.span)
  }
  return { kind: 'exist', path, span }
}

function isListOperationName(name: string): name is ListAst['name'] {
  return listOperationNames.has(name)
}

// 인자 수 오류보다 첫 인자가 경로인지를 먼저 확인한다.
function toList(
  name: ListAst['name'],
  args: readonly ExpressionAst[],
  span: SourceSpan,
): ListAst {
  const [path, ...rest] = args
  if (path !== undefined) {
    requireBarePath(path, name)
    const [argument] = rest
    if (name === 'COUNT' && rest.length === 0) {
      return { kind: 'list', name, path, args: [], span }
    }
    if (name !== 'COUNT' && argument !== undefined && rest.length === 1) {
      return { kind: 'list', name, path, args: [argument], span }
    }
  }
  throw new ZslInvalidArgumentCountError(
    {
      functionName: name,
      expectedArguments: name === 'COUNT' ? 1 : 2,
      actualArguments: args.length,
    },
    span,
  )
}

// 괄호로 감싼 경로는 범위가 첫 구간보다 앞에서 시작한다.
function requireBarePath(
  node: ExpressionAst,
  syntaxName?: string,
): asserts node is PathAst {
  if (node.kind !== 'path' || node.span.start !== node.segments[0].span.start) {
    throw new ZslExpectedPathArgumentError(node.span, syntaxName)
  }
}

function reduceOperators(
  pending: PendingExpression[],
  expression: ExpressionAst,
  token: Token,
): ExpressionAst {
  while (true) {
    const frame = pending.at(-1)
    if (frame?.kind === 'unary') {
      expression = {
        kind: 'unary',
        operator: frame.operator,
        operand: expression,
        span: { start: frame.start, end: expression.span.end },
      }
    } else if (frame?.kind === 'binary') {
      if (
        token.kind === 'operator' &&
        binaryOperatorPrecedence[frame.operator] <
          binaryOperatorPrecedence[token.operator]
      ) {
        return expression
      }
      expression = {
        kind: 'binary',
        operator: frame.operator,
        left: frame.left,
        right: expression,
        span: { start: frame.left.span.start, end: expression.span.end },
      }
    } else if (frame?.kind === 'awaitingFalseBranch') {
      if (token.kind === 'operator' || token.kind === 'question') {
        return expression
      }
      expression = {
        kind: 'conditional',
        condition: frame.condition,
        whenTrue: frame.whenTrue,
        whenFalse: expression,
        span: { start: frame.condition.span.start, end: expression.span.end },
      }
    } else {
      return expression
    }
    pending.pop()
  }
}
