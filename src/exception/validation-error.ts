import type { SourceSpan } from '../ast/index.js'
import type { ZslIssue } from './types.js'
import { ZslError } from './zsl-error.js'

const argumentTypeNames = {
  string: '문자열',
  number: '숫자',
  boolean: '불리언',
  'string | number': '문자열 또는 숫자',
}

export class ZslValidationError extends ZslError<ZslIssue<'validation'>> {
  override readonly name: string = 'ZslValidationError'
  override readonly code: string = 'VALIDATION_ERROR'

  constructor(issues: readonly ZslIssue<'validation'>[]) {
    super('ZSL 검사 또는 평가에 실패했습니다.', issues)
  }
}

export class ZslInvalidArgumentCountError extends ZslValidationError {
  override readonly name = 'ZslInvalidArgumentCountError'
  override readonly code = 'INVALID_ARGUMENT_COUNT'
  readonly functionName: string
  readonly expectedArguments: number
  readonly minimumArguments: number
  readonly actualArguments: number

  constructor(
    {
      functionName,
      expectedArguments,
      minimumArguments = expectedArguments,
      actualArguments,
    }: {
      functionName: string
      expectedArguments: number
      minimumArguments?: number
      actualArguments: number
    },
    span: SourceSpan,
  ) {
    let count = `정확히 ${expectedArguments}개`
    if (expectedArguments - minimumArguments >= 2) {
      count = `${minimumArguments}개 이상 ${expectedArguments}개 이하`
    } else if (minimumArguments < expectedArguments) {
      count = `${minimumArguments}개 또는 ${expectedArguments}개`
    }
    super([
      {
        kind: 'validation',
        message: `'${functionName}' 함수에는 인자가 ${count} 필요합니다.`,
        span,
      },
    ])
    this.functionName = functionName
    this.expectedArguments = expectedArguments
    this.minimumArguments = minimumArguments
    this.actualArguments = actualArguments
  }
}

export class ZslInvalidNumberFormatError extends ZslValidationError {
  override readonly name = 'ZslInvalidNumberFormatError'
  override readonly code = 'INVALID_NUMBER_FORMAT'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: 'FORMAT_NUM에서 사용할 수 없는 숫자 서식입니다.',
        span,
      },
    ])
  }
}

export class ZslUnformattableNumberError extends ZslValidationError {
  override readonly name = 'ZslUnformattableNumberError'
  override readonly code = 'UNFORMATTABLE_NUMBER'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: 'FORMAT_NUM의 서식으로 이 숫자를 표시할 수 없습니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidNumberValueError extends ZslValidationError {
  override readonly name = 'ZslInvalidNumberValueError'
  override readonly code = 'INVALID_NUMBER_VALUE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message:
          'NUM의 인자는 유한한 10진 숫자를 나타내는 문자열이어야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidDateValueError extends ZslValidationError {
  override readonly name = 'ZslInvalidDateValueError'
  override readonly code = 'INVALID_DATE_VALUE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message:
          '날짜·시간 값이 올바르지 않습니다. 문자열은 Z 또는 UTC 오프셋이 포함된 ISO 날짜·시간이어야 하고, 숫자는 표현할 수 있는 범위 안이어야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidDateFormatError extends ZslValidationError {
  override readonly name = 'ZslInvalidDateFormatError'
  override readonly code = 'INVALID_DATE_FORMAT'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: 'FORMAT_DATE에서 사용할 수 없는 날짜 서식입니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidTimeZoneError extends ZslValidationError {
  override readonly name = 'ZslInvalidTimeZoneError'
  override readonly code = 'INVALID_TIME_ZONE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message:
          'FORMAT_DATE의 시간대는 UTC 또는 유효한 IANA 시간대 이름이어야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidArgumentTypeError extends ZslValidationError {
  override readonly name = 'ZslInvalidArgumentTypeError'
  override readonly code = 'INVALID_ARGUMENT_TYPE'
  readonly functionName: string
  readonly expectedType: 'string' | 'number' | 'boolean' | 'string | number'

  constructor(
    {
      functionName,
      expectedType,
    }: {
      functionName: string
      expectedType: 'string' | 'number' | 'boolean' | 'string | number'
    },
    span: SourceSpan,
  ) {
    super([
      {
        kind: 'validation',
        message: `'${functionName}' 함수의 인자는 ${argumentTypeNames[expectedType]} 타입이어야 합니다.`,
        span,
      },
    ])
    this.functionName = functionName
    this.expectedType = expectedType
  }
}

export class ZslInvalidPathKeyTypeError extends ZslValidationError {
  override readonly name = 'ZslInvalidPathKeyTypeError'
  override readonly code = 'INVALID_PATH_KEY_TYPE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: '경로의 계산 구간은 문자열로 평가되어야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidPathResultError extends ZslValidationError {
  override readonly name = 'ZslInvalidPathResultError'
  override readonly code = 'INVALID_PATH_RESULT'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message:
          '경로의 값은 문자열, 불리언, null, 유한한 숫자 또는 bigint여야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidListTargetError extends ZslValidationError {
  override readonly name = 'ZslInvalidListTargetError'
  override readonly code = 'INVALID_LIST_TARGET'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: '목록 연산의 경로 값은 배열이어야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidListItemError extends ZslValidationError {
  override readonly name = 'ZslInvalidListItemError'
  override readonly code = 'INVALID_LIST_ITEM'
  readonly index: number

  constructor({ index }: { index: number }, span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: `목록의 ${index}번 항목은 문자열, 불리언, null, 유한한 숫자 또는 bigint여야 합니다.`,
        span,
      },
    ])
    this.index = index
  }
}

export class ZslInvalidConditionTypeError extends ZslValidationError {
  override readonly name = 'ZslInvalidConditionTypeError'
  override readonly code = 'INVALID_CONDITION_TYPE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: '삼항 연산자의 조건은 불리언이어야 합니다.',
        span,
      },
    ])
  }
}

export class ZslDivisionByZeroError extends ZslValidationError {
  override readonly name = 'ZslDivisionByZeroError'
  override readonly code = 'DIVISION_BY_ZERO'

  constructor(span: SourceSpan) {
    super([{ kind: 'validation', message: '0으로 나눌 수 없습니다.', span }])
  }
}

export class ZslNonFiniteArithmeticResultError extends ZslValidationError {
  override readonly name = 'ZslNonFiniteArithmeticResultError'
  override readonly code = 'NON_FINITE_ARITHMETIC_RESULT'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: '산술 연산 결과는 유한한 값이어야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidArithmeticOperandTypeError extends ZslValidationError {
  override readonly name = 'ZslInvalidArithmeticOperandTypeError'
  override readonly code = 'INVALID_ARITHMETIC_OPERAND_TYPE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: '산술 연산의 피연산자는 숫자여야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidComparisonOperandTypeError extends ZslValidationError {
  override readonly name = 'ZslInvalidComparisonOperandTypeError'
  override readonly code = 'INVALID_COMPARISON_OPERAND_TYPE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: '크기 비교의 피연산자는 숫자여야 합니다.',
        span,
      },
    ])
  }
}

export class ZslInvalidLogicalOperandTypeError extends ZslValidationError {
  override readonly name = 'ZslInvalidLogicalOperandTypeError'
  override readonly code = 'INVALID_LOGICAL_OPERAND_TYPE'

  constructor(span: SourceSpan) {
    super([
      {
        kind: 'validation',
        message: '논리 연산의 피연산자는 불리언이어야 합니다.',
        span,
      },
    ])
  }
}
