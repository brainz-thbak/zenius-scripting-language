import {
  ZslInvalidArgumentTypeError,
  ZslInvalidDateValueError,
} from '../exception/index.js'
import { parseInstant } from './format-date.js'
import type { EvaluateFunction } from './functions.js'

export const date: EvaluateFunction = (args) => {
  const [arg] = args
  if (typeof arg.value !== 'string') {
    throw new ZslInvalidArgumentTypeError(
      { functionName: 'DATE', expectedType: 'string' },
      arg.span,
    )
  }
  const instant = parseInstant(arg.value)
  if (instant === undefined) {
    throw new ZslInvalidDateValueError(arg.span)
  }
  return instant
}
