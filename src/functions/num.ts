import {
  ZslInvalidArgumentTypeError,
  ZslInvalidNumberValueError,
} from '../exception/index.js'
import type { EvaluateFunction } from './functions.js'

// 숫자 부분은 숫자 리터럴과 같고, 부호·지수·앞뒤 공백만 더 받는다.
const numberPattern =
  /^[ \t\n\r]*([+-]?)(\d+(?:\.\d+)?)(?:[eE]([+-]?\d+))?[ \t\n\r]*$/u

export const num: EvaluateFunction = (args) => {
  const [arg] = args
  const value = arg.value
  if (
    typeof value === 'bigint' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return value
  }
  if (typeof value !== 'string') {
    throw new ZslInvalidArgumentTypeError(
      { functionName: 'NUM', expectedType: 'string' },
      arg.span,
    )
  }

  const match = numberPattern.exec(value)
  if (match === null) {
    throw new ZslInvalidNumberValueError(arg.span)
  }
  const [, sign = '', digits = '', exponent] = match
  const number = Number(
    exponent === undefined
      ? `${sign}${digits}`
      : `${sign}${digits}e${exponent}`,
  )
  if (!Number.isFinite(number)) {
    throw new ZslInvalidNumberValueError(arg.span)
  }
  if (
    exponent === undefined &&
    !digits.includes('.') &&
    !Number.isSafeInteger(number)
  ) {
    return BigInt(`${sign}${digits}`)
  }
  return number
}
