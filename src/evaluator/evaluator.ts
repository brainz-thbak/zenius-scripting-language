import type {
  ArithmeticOperator,
  CallAst,
  EqualityOperator,
  ExpressionAst,
  LiteralValue,
  NumericValue,
  OrderingOperator,
  PathAst,
  SourceSpan,
} from '../ast/index.js'
import { readOwnValue, toLookupResult } from '../context/lookup.js'
import {
  ZslDivisionByZeroError,
  ZslInvalidArithmeticOperandTypeError,
  ZslInvalidComparisonOperandTypeError,
  ZslInvalidConditionTypeError,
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

interface PathWalk {
  readonly path: PathAst
  readonly exist: boolean
  index: number
  target: unknown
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

// maxOutputLength를 주면 문자열 연결 결과의 길이도 그 한도로 제한한다.
export function evaluateExpression(
  ast: ExpressionAst,
  context: ZslContext = {},
  maxOutputLength?: number,
): LiteralValue {
  const pending: PendingOperation[] = []
  let value = descendToValue(ast, pending, context)

  for (let frame = pending.pop(); frame; frame = pending.pop()) {
    switch (frame.kind) {
      case 'condition': {
        const { condition, whenTrue, whenFalse } = frame.node
        if (typeof value !== 'boolean') {
          throw new ZslInvalidConditionTypeError(condition.span)
        }
        value = descendToValue(value ? whenTrue : whenFalse, pending, context)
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
        value = descendToValue(binary.right, pending, context)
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
          value = frame.evaluate(args, context, node.span)
          break
        }
        frame.argumentSpan = next.span
        pending.push(frame)
        value = descendToValue(next, pending, context)
        break
      }
      case 'pathKey': {
        const { walk } = frame
        const segment = walk.path.segments[walk.index]
        if (typeof value !== 'string') {
          throw new ZslInvalidPathKeyTypeError(segment.span)
        }
        walk.target = readOwnValue(walk.target, value)
        walk.index++
        const next = continuePath(walk, pending)
        value =
          next.kind === 'value'
            ? next.value
            : descendToValue(next.expression, pending, context)
        break
      }
    }
  }
  return value
}

type PathStep =
  | { readonly kind: 'value'; readonly value: LiteralValue }
  | { readonly kind: 'key'; readonly expression: ExpressionAst }

// 구간을 앞에서부터 조회한다. 계산 구간을 만나면 pathKey를 쌓고 그 표현식을 돌려준다.
function continuePath(walk: PathWalk, pending: PendingOperation[]): PathStep {
  const { segments } = walk.path
  for (; walk.index < segments.length; walk.index++) {
    const segment = segments[walk.index]
    if (segment.kind === 'computed') {
      pending.push({ kind: 'pathKey', walk })
      return { kind: 'key', expression: segment.expression }
    }
    walk.target = readOwnValue(walk.target, segment.name)
  }
  if (walk.exist) {
    return { kind: 'value', value: walk.target !== undefined }
  }
  const value = toLookupResult(walk.target)
  if (value === undefined) {
    throw new ZslInvalidPathResultError(walk.path.span)
  }
  return { kind: 'value', value }
}

function descendToValue(
  node: ExpressionAst,
  pending: PendingOperation[],
  context: ZslContext,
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
        const evaluate = resolveCall(node)
        const first = node.args[0]
        if (first === undefined) {
          return evaluate([], context, node.span)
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
      case 'exist': {
        const path = node.kind === 'path' ? node : node.path
        const next = continuePath(
          { path, exist: node.kind === 'exist', index: 0, target: context },
          pending,
        )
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
