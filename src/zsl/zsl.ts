import {
  type ZslDiagnostic,
  ZslInputLengthLimitExceededError,
  ZslInvalidSourceTypeError,
} from '../exception/index.js'
import { completeTemplate } from '../completion/complete.js'
import { findSignatureHelp } from '../completion/path-position.js'
import { Expression } from '../expression/index.js'
import { normalizeTimeZoneOption } from '../functions/format-date.js'
import { checkTemplatePaths } from '../schema/check-paths.js'
import { compileTemplate, readTemplate } from '../template/template.js'
import { tokenizeTemplate } from './tokenize.js'
import type {
  ZslCompleteOptions,
  ZslCompletion,
  ZslOptions,
  ZslSchema,
  ZslSignatureHelp,
  ZslToken,
} from './types.js'

const DEFAULT_MAX_INPUT_LENGTH = 16_384
const DEFAULT_MAX_OUTPUT_LENGTH = 65_536
const defaultTimeZones = new WeakMap<ZSL, string>()

export class ZSL {
  readonly maxInputLength?: number | undefined
  readonly maxOutputLength?: number | undefined
  readonly timeZone?: string | undefined

  constructor(options?: ZslOptions) {
    this.compile = this.compile.bind(this)
    this.tokenize = this.tokenize.bind(this)
    this.diagnose = this.diagnose.bind(this)
    this.checkPaths = this.checkPaths.bind(this)
    this.complete = this.complete.bind(this)
    this.signatureHelp = this.signatureHelp.bind(this)
    validateOptions(options)

    this.maxInputLength =
      readLengthLimit('maxInputLength', options?.maxInputLength) ??
      DEFAULT_MAX_INPUT_LENGTH
    this.maxOutputLength =
      readLengthLimit('maxOutputLength', options?.maxOutputLength) ??
      DEFAULT_MAX_OUTPUT_LENGTH
    const timeZone = normalizeTimeZoneOption(options?.timeZone)
    this.timeZone = timeZone
    if (timeZone !== undefined) {
      defaultTimeZones.set(this, timeZone)
    }
  }

  compile(source: string): Expression {
    validateSource(this, source)
    const timeZone = defaultTimeZones.get(this)
    return new Expression(
      compileTemplate(source, timeZone),
      this.maxOutputLength,
      timeZone,
    )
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
    for (const result of readTemplate(source, defaultTimeZones.get(this))) {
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

  checkPaths(
    source: string,
    schema: ZslSchema | undefined,
  ): readonly ZslDiagnostic[] {
    validateSourceType(source)
    const maxInputLength = this.maxInputLength
    if (
      (maxInputLength !== undefined && source.length > maxInputLength) ||
      schema === undefined
    ) {
      return []
    }
    return checkTemplatePaths(source, schema, defaultTimeZones.get(this))
  }

  complete(
    source: string,
    offset: number,
    options?: ZslCompleteOptions,
  ): ZslCompletion {
    validateSourceType(source)
    validateOffset(source, offset)
    validateOptions(options)
    // 교체 범위에서 -0은 0으로 돌려준다.
    const position = offset === 0 ? 0 : offset
    const maxInputLength = this.maxInputLength
    if (maxInputLength !== undefined && source.length > maxInputLength) {
      return { span: { start: position, end: position }, items: [] }
    }
    return completeTemplate(source, position, options)
  }

  signatureHelp(source: string, offset: number): ZslSignatureHelp | undefined {
    validateSourceType(source)
    validateOffset(source, offset)
    const maxInputLength = this.maxInputLength
    if (maxInputLength !== undefined && source.length > maxInputLength) {
      return undefined
    }
    return findSignatureHelp(source, offset)
  }
}

function validateOffset(source: string, offset: unknown): void {
  if (
    typeof offset !== 'number' ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > source.length
  ) {
    throw new RangeError(
      'offset 에는 0 이상 원문 길이 이하의 정수를 지정해야 합니다.',
    )
  }
}

function validateOptions(options: unknown): void {
  if (
    options !== undefined &&
    (typeof options !== 'object' || options === null || Array.isArray(options))
  ) {
    throw new TypeError('ZSL 옵션은 객체여야 합니다.')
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
  option: 'maxInputLength' | 'maxOutputLength',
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
