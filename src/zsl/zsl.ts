import {
  type ZslDiagnostic,
  ZslInputLengthLimitExceededError,
  ZslInvalidSourceTypeError,
} from '../exception/index.js'
import { Expression } from '../expression/index.js'
import { compileTemplate, readTemplate } from '../template/template.js'
import { tokenizeTemplate } from './tokenize.js'
import type { ZslOptions, ZslToken } from './types.js'

const DEFAULT_MAX_INPUT_LENGTH = 16_384
const DEFAULT_MAX_OUTPUT_LENGTH = 65_536

export class ZSL {
  readonly maxInputLength?: number | undefined
  readonly maxOutputLength?: number | undefined

  constructor(options?: ZslOptions) {
    this.compile = this.compile.bind(this)
    this.tokenize = this.tokenize.bind(this)
    this.diagnose = this.diagnose.bind(this)
    if (
      options !== undefined &&
      (typeof options !== 'object' ||
        options === null ||
        Array.isArray(options))
    ) {
      throw new TypeError('ZSL 옵션은 객체여야 합니다.')
    }

    this.maxInputLength =
      readLengthLimit('maxInputLength', options?.maxInputLength) ??
      DEFAULT_MAX_INPUT_LENGTH
    this.maxOutputLength =
      readLengthLimit('maxOutputLength', options?.maxOutputLength) ??
      DEFAULT_MAX_OUTPUT_LENGTH
  }

  compile(source: string): Expression {
    validateSource(this, source)
    return new Expression(compileTemplate(source), this.maxOutputLength)
  }

  tokenize(source: string): readonly ZslToken[] {
    validateSource(this, source)
    return tokenizeTemplate(source)
  }

  diagnose(source: string): readonly ZslDiagnostic[] {
    validateSourceType(source)
    const maxInputLength = this.maxInputLength
    if (maxInputLength !== undefined && source.length > maxInputLength) {
      const error = new ZslInputLengthLimitExceededError(maxInputLength)
      return [
        {
          code: error.code,
          message: error.message,
          span: { start: maxInputLength, end: source.length },
        },
      ]
    }

    const diagnostics: ZslDiagnostic[] = []
    for (const result of readTemplate(source)) {
      if (result.kind !== 'error') {
        continue
      }
      // 구간마다 진단은 하나다. 오류 세부 항목이 여럿이어도 첫 항목만 쓴다.
      const { code, issues } = result.error
      const [issue] = issues
      if (issue !== undefined) {
        diagnostics.push({ code, message: issue.message, span: issue.span })
      }
    }
    return diagnostics
  }
}

function validateSource(zsl: ZSL, source: unknown): asserts source is string {
  validateSourceType(source)
  const maxInputLength = zsl.maxInputLength
  if (maxInputLength !== undefined && source.length > maxInputLength) {
    throw new ZslInputLengthLimitExceededError(maxInputLength)
  }
}

function validateSourceType(source: unknown): asserts source is string {
  if (typeof source !== 'string') {
    throw new ZslInvalidSourceTypeError()
  }
}

function readLengthLimit(
  option: keyof ZslOptions,
  value: unknown,
): number | undefined {
  if (value === undefined) {
    return undefined
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(
      `${option} 옵션에는 0 이상의 안전한 정수를 지정해야 합니다.`,
    )
  }
  return value
}
