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
) => LiteralValue

interface BuiltinFunction {
  readonly argumentCount: number
  readonly evaluate: EvaluateFunction
}

const builtinFunctionTable = {
  FORMAT_NUM: { argumentCount: 2, evaluate: formatNum },
  FORMAT_DATE: { argumentCount: 3, evaluate: formatDate },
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

export function resolveCall(call: CallAst): EvaluateFunction {
  const fn = builtinFunctions.get(call.name)
  if (fn === undefined) {
    throw new ZslUnknownFunctionError(call.name, call.span)
  }
  if (call.args.length !== fn.argumentCount) {
    throw new ZslInvalidArgumentCountError(
      {
        functionName: call.name,
        expectedArguments: fn.argumentCount,
        actualArguments: call.args.length,
      },
      call.span,
    )
  }
  return fn.evaluate
}
