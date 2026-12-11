import type {
  ArithmeticOperator,
  CallAst,
  EqualityOperator,
  ExpressionAst,
  ListAst,
  LiteralValue,
  NumericValue,
  OrderingOperator,
  PathAst,
  SourceSpan,
} from '../ast/index.js'
import {
  readOwnIndex,
  readOwnValue,
  toLookupResult,
} from '../context/lookup.js'
import {
  ZslDivisionByZeroError,
  ZslInvalidArgumentTypeError,
  ZslInvalidArithmeticOperandTypeError,
  ZslInvalidComparisonOperandTypeError,
  ZslInvalidConditionTypeError,
  ZslInvalidListItemError,
  ZslInvalidListTargetError,
  ZslInvalidLogicalOperandTypeError,
  ZslInvalidPathKeyTypeError,
  ZslInvalidPathResultError,
  ZslNonFiniteArithmeticResultError,
  type ZslValidationError,
} from '../exception/index.js'
import type { ZslContext } from '../expression/index.js'
import {
  type EvaluateFunction,
  type EvaluatedArgument,
  resolveCall,
} from '../functions/functions.js'
import { joinWithinOutputLimit } from './output-limit.js'
import { renderValue } from './render-value.js'

const arithmeticOperations: Readonly<
  Record<ArithmeticOperator, (left: number, right: number) => number>
> = {
  '+': (left, right) => left + right,
  '-': (left, right) => left - right,
  '*': (left, right) => left * right,
  '/': (left, right) => left / right,
  '%': (left, right) => left % right,
}

const orderingOperations: Readonly<
  Record<OrderingOperator, (left: NumericValue, right: NumericValue) => boolean>
> = {
  '<': (left, right) => left < right,
  '<=': (left, right) => left <= right,
  '>': (left, right) => left > right,
  '>=': (left, right) => left >= right,
}

type PathNode = Extract<ExpressionAst, { kind: 'path' | 'exist' | 'list' }>

// node는 경로 조회를 시작한 노드다. 경로 끝에서 값을 돌려줄지, 존재 여부를 돌려줄지, 목록 연산을 이어갈지 정한다.
interface PathWalk {
  readonly node: PathNode
  index: number
  target: unknown
}

function pathOf(node: PathNode): PathAst {
  return node.kind === 'path' ? node : node.path
}

type PendingOperation =
  | {
      readonly kind: 'condition'
      readonly node: Extract<ExpressionAst, { kind: 'conditional' }>
    }
  | { readonly kind: 'unary'; readonly operandSpan: SourceSpan }
  | {
      readonly kind: 'left'
      readonly node: Extract<ExpressionAst, { kind: 'binary' }>
    }
  | {
      readonly kind: 'additionRight'
      readonly left: LiteralValue
      readonly leftSpan: SourceSpan
      readonly rightSpan: SourceSpan
      readonly span: SourceSpan
    }
  | {
      readonly kind: 'arithmeticRight'
      // +는 문자열 연결 여부를 정해야 하므로 additionRight로만 평가한다.
      readonly operator: Exclude<ArithmeticOperator, '+'>
      readonly left: NumericValue
      readonly rightSpan: SourceSpan
      readonly span: SourceSpan
    }
  | {
      readonly kind: 'orderingRight'
      readonly operator: OrderingOperator
      readonly left: NumericValue
      readonly rightSpan: SourceSpan
    }
  | {
      readonly kind: 'equalityRight'
      readonly operator: EqualityOperator
      readonly left: LiteralValue
    }
  | { readonly kind: 'logicalRight'; readonly span: SourceSpan }
  | {
      readonly kind: 'call'
      readonly node: CallAst
      readonly evaluate: EvaluateFunction
      readonly args: EvaluatedArgument[]
      argumentSpan: SourceSpan
    }
  | { readonly kind: 'pathKey'; readonly walk: PathWalk }
  | {
      readonly kind: 'listArgument'
      readonly node: Extract<ListAst, { name: 'JOIN' | 'CONTAINS' }>
      readonly target: readonly unknown[]
    }

// maxOutputLength를 주면 문자열 연결 결과의 길이도 그 한도로 제한한다.
export function evaluateExpression(
  ast: ExpressionAst,
  context: ZslContext = {},
  maxOutputLength?: number,
  timeZone?: string,
): LiteralValue {
  const pending: PendingOperation[] = []
  const descend = (node: ExpressionAst) =>
    descendToValue(node, pending, context, timeZone)
  let value = descend(ast)

  for (let frame = pending.pop(); frame; frame = pending.pop()) {
    switch (frame.kind) {
      case 'condition': {
        const { condition, whenTrue, whenFalse } = frame.node
        if (typeof value !== 'boolean') {
          throw new ZslInvalidConditionTypeError(condition.span)
        }
        value = descend(value ? whenTrue : whenFalse)
        break
      }
      case 'unary':
        value = -requireNumeric(value, frame.operandSpan)
        break
      case 'left': {
        const binary = frame.node
        switch (binary.operator) {
          case '??':
            if (value !== null) {
              continue
            }
            break
          case '&&':
          case '||': {
            const left = requireBoolean(value, binary.left.span)
            const shortCircuit = binary.operator === '&&' ? !left : left
            if (shortCircuit) {
              continue
            }
            pending.push({ kind: 'logicalRight', span: binary.right.span })
            break
          }
          case '<':
          case '<=':
          case '>':
          case '>=':
            pending.push({
              kind: 'orderingRight',
              operator: binary.operator,
              left: requireNumeric(
                value,
                binary.left.span,
                ZslInvalidComparisonOperandTypeError,
              ),
              rightSpan: binary.right.span,
            })
            break
          case '==':
          case '!=':
            pending.push({
              kind: 'equalityRight',
              operator: binary.operator,
              left: value,
            })
            break
          // 문자열 연결 여부는 양쪽 값을 모두 알아야 정할 수 있다.
          case '+':
            pending.push({
              kind: 'additionRight',
              left: value,
              leftSpan: binary.left.span,
              rightSpan: binary.right.span,
              span: binary.span,
            })
            break
          default:
            pending.push({
              kind: 'arithmeticRight',
              operator: binary.operator,
              left: requireNumeric(value, binary.left.span),
              rightSpan: binary.right.span,
              span: binary.span,
            })
        }
        value = descend(binary.right)
        break
      }
      case 'additionRight': {
        const { left } = frame
        if (typeof left === 'string' || typeof value === 'string') {
          value = joinWithinOutputLimit(
            renderValue(left),
            renderValue(value),
            maxOutputLength,
          )
          break
        }
        value = computeArithmetic(
          '+',
          requireNumeric(left, frame.leftSpan),
          requireNumeric(value, frame.rightSpan),
          frame.span,
        )
        break
      }
      case 'arithmeticRight': {
        const right = requireNumeric(value, frame.rightSpan)
        if (
          (frame.operator === '/' || frame.operator === '%') &&
          (right === 0 || right === 0n)
        ) {
          throw new ZslDivisionByZeroError(frame.rightSpan)
        }
        value = computeArithmetic(frame.operator, frame.left, right, frame.span)
        break
      }
      case 'orderingRight': {
        const right = requireNumeric(
          value,
          frame.rightSpan,
          ZslInvalidComparisonOperandTypeError,
        )
        value = orderingOperations[frame.operator](frame.left, right)
        break
      }
      case 'equalityRight': {
        const equal = valuesEqual(frame.left, value)
        value = frame.operator === '==' ? equal : !equal
        break
      }
      case 'logicalRight':
        requireBoolean(value, frame.span)
        break
      case 'call': {
        const { args, node } = frame
        args.push({ value, span: frame.argumentSpan })
        const next = node.args[args.length]
        if (next === undefined) {
          value = frame.evaluate(args, context, node.span, timeZone)
          break
        }
        frame.argumentSpan = next.span
        pending.push(frame)
        value = descend(next)
        break
      }
      case 'pathKey': {
        const { walk } = frame
        const segment = pathOf(walk.node).segments[walk.index]
        if (typeof value !== 'string') {
          throw new ZslInvalidPathKeyTypeError(segment.span)
        }
        walk.target = readOwnValue(walk.target, value)
        walk.index++
        const next = continuePath(walk, pending)
        value = next.kind === 'value' ? next.value : descend(next.expression)
        break
      }
      case 'listArgument': {
        const { node, target } = frame
        const argumentSpan = node.args[0].span
        if (node.name === 'JOIN') {
          if (typeof value !== 'string') {
            throw new ZslInvalidArgumentTypeError(
              { functionName: node.name, expectedType: 'string' },
              argumentSpan,
            )
          }
          value = joinListItems(target, value, node.path.span, maxOutputLength)
          break
        }
        value = containsListItem(target, value, node.path.span)
        break
      }
    }
  }
  return value
}

type PathStep =
  | { readonly kind: 'value'; readonly value: LiteralValue }
  | { readonly kind: 'expression'; readonly expression: ExpressionAst }

// 구간을 앞에서부터 조회한다. 계산 구간이나 목록 연산의 인자를 만나면 프레임을 쌓고 평가할 표현식을 돌려준다.
function continuePath(walk: PathWalk, pending: PendingOperation[]): PathStep {
  const path = pathOf(walk.node)
  const { segments } = path
  for (; walk.index < segments.length; walk.index++) {
    const segment = segments[walk.index]
    if (segment.kind === 'computed') {
      pending.push({ kind: 'pathKey', walk })
      return { kind: 'expression', expression: segment.expression }
    }
    walk.target = readOwnValue(walk.target, segment.name)
  }

  const { node, target } = walk
  switch (node.kind) {
    case 'exist':
      return { kind: 'value', value: target !== undefined }
    case 'list': {
      if (!Array.isArray(target)) {
        throw new ZslInvalidListTargetError(path.span)
      }
      if (node.name === 'COUNT') {
        return { kind: 'value', value: target.length }
      }
      pending.push({ kind: 'listArgument', node, target })
      return { kind: 'expression', expression: node.args[0] }
    }
    case 'path': {
      const value = toLookupResult(target)
      if (value === undefined) {
        throw new ZslInvalidPathResultError(path.span)
      }
      return { kind: 'value', value }
    }
  }
}

// 항목은 경로의 최종값과 같은 규칙으로 읽는다. 빈 칸과 접근자 항목은 null이다.
function readListItem(
  target: readonly unknown[],
  index: number,
  span: SourceSpan,
): LiteralValue {
  const item = toLookupResult(readOwnIndex(target, index))
  if (item === undefined) {
    throw new ZslInvalidListItemError({ index }, span)
  }
  return item
}

// 항목을 읽을 때마다 이어 붙여, 출력 한도를 넘는 순간 뒤 항목을 읽지 않고 중단한다.
function joinListItems(
  target: readonly unknown[],
  separator: string,
  span: SourceSpan,
  maxOutputLength: number | undefined,
): string {
  let result = ''
  for (let index = 0; index < target.length; index++) {
    if (index > 0) {
      result = joinWithinOutputLimit(result, separator, maxOutputLength)
    }
    const item = readListItem(target, index, span)
    result = joinWithinOutputLimit(result, renderValue(item), maxOutputLength)
  }
  return result
}

// 모든 항목을 검사한 뒤 비교해, 오류 여부가 일치하는 항목의 위치에 따라 달라지지 않게 한다.
// 항목을 모아 두지 않고 두 번 읽는다. 빈 칸이 많은 큰 배열에서도 길이만큼 메모리를 쓰지 않는다.
function containsListItem(
  target: readonly unknown[],
  expected: LiteralValue,
  span: SourceSpan,
): boolean {
  for (let index = 0; index < target.length; index++) {
    readListItem(target, index, span)
  }
  for (let index = 0; index < target.length; index++) {
    if (valuesEqual(readListItem(target, index, span), expected)) {
      return true
    }
  }
  return false
}

function descendToValue(
  node: ExpressionAst,
  pending: PendingOperation[],
  context: ZslContext,
  timeZone: string | undefined,
): LiteralValue {
  while (node.kind !== 'literal') {
    switch (node.kind) {
      case 'conditional':
        pending.push({ kind: 'condition', node })
        node = node.condition
        break
      case 'unary':
        pending.push({ kind: 'unary', operandSpan: node.operand.span })
        node = node.operand
        break
      case 'binary':
        pending.push({ kind: 'left', node })
        node = node.left
        break
      case 'call': {
        const evaluate = resolveCall(node, timeZone)
        const first = node.args[0]
        if (first === undefined) {
          return evaluate([], context, node.span, timeZone)
        }
        pending.push({
          kind: 'call',
          node,
          evaluate,
          args: [],
          argumentSpan: first.span,
        })
        node = first
        break
      }
      case 'path':
      case 'exist':
      case 'list': {
        const next = continuePath({ node, index: 0, target: context }, pending)
        if (next.kind === 'value') {
          return next.value
        }
        node = next.expression
        break
      }
    }
  }
  return node.value
}

function computeArithmetic(
  operator: ArithmeticOperator,
  left: NumericValue,
  right: NumericValue,
  span: SourceSpan,
): NumericValue {
  const result = evaluateArithmeticWithinLimits(operator, left, right)
  if (result === undefined || !Number.isFinite(Number(result))) {
    throw new ZslNonFiniteArithmeticResultError(span)
  }
  return result
}

// JavaScript 엔진이 표현할 수 있는 bigint 크기를 넘으면 RangeError를 던진다.
// 이 결과는 Number로도 유한하지 않으므로 undefined로 돌려 같은 산술 오류로 보고한다.
function evaluateArithmeticWithinLimits(
  operator: ArithmeticOperator,
  left: NumericValue,
  right: NumericValue,
): NumericValue | undefined {
  try {
    return evaluateArithmetic(operator, left, right)
  } catch (error) {
    if (error instanceof RangeError) {
      return undefined
    }
    throw error
  }
}

function evaluateArithmetic(
  operator: ArithmeticOperator,
  left: NumericValue,
  right: NumericValue,
): NumericValue {
  if (
    (typeof left === 'bigint' || typeof right === 'bigint') &&
    (typeof left === 'bigint' || Number.isInteger(left)) &&
    (typeof right === 'bigint' || Number.isInteger(right))
  ) {
    const integerLeft = BigInt(left)
    const integerRight = BigInt(right)
    switch (operator) {
      case '+':
        return integerLeft + integerRight
      case '-':
        return integerLeft - integerRight
      case '*':
        return integerLeft * integerRight
      case '/':
        if (integerLeft % integerRight === 0n) {
          return integerLeft / integerRight
        }
        break
      case '%':
        return integerLeft % integerRight
    }
  }
  return arithmeticOperations[operator](Number(left), Number(right))
}

function valuesEqual(left: LiteralValue, right: LiteralValue): boolean {
  if (typeof left === 'number' && typeof right === 'bigint') {
    return Number.isInteger(left) && BigInt(left) === right
  }
  if (typeof left === 'bigint' && typeof right === 'number') {
    return Number.isInteger(right) && left === BigInt(right)
  }
  return left === right
}

function requireNumeric(
  value: LiteralValue,
  span: SourceSpan,
  OperandTypeError: new (
    span: SourceSpan,
  ) => ZslValidationError = ZslInvalidArithmeticOperandTypeError,
): NumericValue {
  if (typeof value !== 'number' && typeof value !== 'bigint') {
    throw new OperandTypeError(span)
  }
  return value
}

function requireBoolean(value: LiteralValue, span: SourceSpan): boolean {
  if (typeof value !== 'boolean') {
    throw new ZslInvalidLogicalOperandTypeError(span)
  }
  return value
}
