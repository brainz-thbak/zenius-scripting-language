import type { CallAst, LiteralValue, SourceSpan } from '../ast/index.js'
import {
  ZslInvalidArgumentCountError,
  ZslUnknownFunctionError,
} from '../exception/index.js'
import type { ZslContext } from '../expression/index.js'
import { date } from './date.js'
import { formatDate } from './format-date.js'
import { formatNum } from './format-num.js'
import { num } from './num.js'

export interface EvaluatedArgument {
  readonly value: LiteralValue
  readonly span: SourceSpan
}

export type EvaluateFunction = (
  args: readonly EvaluatedArgument[],
  context: ZslContext,
  span: SourceSpan,
  timeZone?: string,
) => LiteralValue

interface BuiltinFunction {
  readonly argumentCount: number
  readonly minimumArgumentsWithTimeZone?: number
  readonly evaluate: EvaluateFunction
}

const builtinFunctionTable = {
  FORMAT_NUM: { argumentCount: 2, evaluate: formatNum },
  FORMAT_DATE: {
    argumentCount: 3,
    minimumArgumentsWithTimeZone: 2,
    evaluate: formatDate,
  },
  NUM: { argumentCount: 1, evaluate: num },
  DATE: { argumentCount: 1, evaluate: date },
} as const satisfies Record<string, BuiltinFunction>

export type BuiltinArgumentCounts = {
  readonly [Name in keyof typeof builtinFunctionTable]: (typeof builtinFunctionTable)[Name]['argumentCount']
}

export const builtinFunctions: ReadonlyMap<string, BuiltinFunction> = new Map(
  Object.entries(builtinFunctionTable),
)

export const builtinFunctionNames = Object.keys(
  builtinFunctionTable,
) as readonly (keyof BuiltinArgumentCounts)[]

export function resolveCall(
  call: CallAst,
  timeZone?: string,
): EvaluateFunction {
  const fn = builtinFunctions.get(call.name)
  if (fn === undefined) {
    throw new ZslUnknownFunctionError(call.name, call.span)
  }
  const minimumArguments =
    timeZone === undefined
      ? fn.argumentCount
      : (fn.minimumArgumentsWithTimeZone ?? fn.argumentCount)
  if (
    call.args.length < minimumArguments ||
    call.args.length > fn.argumentCount
  ) {
    throw new ZslInvalidArgumentCountError(
      {
        functionName: call.name,
        expectedArguments: fn.argumentCount,
        minimumArguments,
        actualArguments: call.args.length,
      },
      call.span,
    )
  }
  return fn.evaluate
}
