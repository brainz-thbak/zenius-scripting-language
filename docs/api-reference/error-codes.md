---

toc_max_heading_level: 2

---

# 오류 클래스와 코드

패키지에서 가져올 수 있는 오류 클래스와 그 클래스가 제공하는 `code`, 오류 클래스가 없는 진단 `code`를 정리한다. 아래 호출 예제에서 `zsl`은 `new ZSL()`로 만든 인스턴스다. [공통 오류 속성](zsl-error.md)

## 문법 오류

`ZslSyntaxError`는 `ZslError<ZslIssue<'syntax'>>`를 상속한다.

```ts
new ZslSyntaxError(issues: readonly ZslIssue<'syntax'>[])
```

`issues`에는 직접 생성한 오류에 담을 문법 오류 세부 항목을 전달한다. 아래 구체 오류의 생성자는 `span: ZslIssue['span']`을 받으며, 이 범위에 대한 문법 오류 세부 항목 하나를 생성한다. [소스 범위](zsl-issue.md)

### ZslSyntaxError

`SYNTAX_ERROR`. 문법 오류를 나타내는 분류 클래스다. 직접 생성할 때 이 코드를 사용한다.

```ts
new ZslSyntaxError([])
```

### ZslUnexpectedCharacterError

`UNEXPECTED_CHARACTER`. 표현식에서 인식할 수 없는 문자소를 만났다. 오류 범위는 해당 문자소 전체다.

```ts
zsl.compile('${1 + 😀}')
```

### ZslUnsupportedEscapeError

`UNSUPPORTED_ESCAPE`. 문자열 리터럴에 지원하지 않는 이스케이프가 있다.

```ts
zsl.compile('${"\\q"}')
```

### ZslInvalidStringCharacterError

`INVALID_STRING_CHARACTER`. 문자열 리터럴에 이스케이프하지 않은 U+0000부터 U+001F까지의 제어 문자가 있다.

```ts
zsl.compile('${"a\nb"}')
```

### ZslUnterminatedStringError

`UNTERMINATED_STRING`. 표현식의 문자열을 읽는 중 닫는 따옴표 없이 입력이 끝났다.

```ts
new ZslUnterminatedStringError({ start: 2, end: 4 })
```

### ZslMissingFractionDigitError

`MISSING_FRACTION_DIGIT`. 숫자 리터럴의 소수점 뒤에 숫자가 없다.

```ts
zsl.compile('${14.}')
```

### ZslNonFiniteNumberLiteralError

`NON_FINITE_NUMBER_LITERAL`. 숫자 리터럴을 `Number`로 변환한 값이 유한하지 않다.

```ts
zsl.compile('${' + '9'.repeat(309) + '}')
```

### ZslMissingCallOpeningParenError

`MISSING_CALL_OPENING_PAREN`. 식별자 뒤에 여는 괄호 `(`나 경로 구분자 `::`가 없다. 오류 범위는 식별자다.

```ts
zsl.compile('${FORMAT_NUM}')
```

### ZslUnknownFunctionError

`UNKNOWN_FUNCTION`. 파서가 등록되지 않은 함수 호출을 만났다. 오류 범위는 함수 이름이다.

생성자는 `functionName: string`을 `span` 앞에 받는다.

```ts
zsl.compile('${missing()}')
```

### ZslMissingOperandError

`MISSING_OPERAND`. 피연산자가 필요한 위치에 표현식이 없다.

```ts
zsl.compile('${1 +}')
```

### ZslConsecutiveUnaryOperatorError

`CONSECUTIVE_UNARY_OPERATOR`. 단항 연산자의 피연산자 자리에 단항 연산자가 연달아 나왔다. 오류 범위는 두 번째 단항 연산자다. 괄호로 감싼 `-(-1)`과 이항 연산자 뒤의 `1 - -2`는 허용한다.

```ts
zsl.compile('${- -1}')
```

### ZslExpectedPathSegmentError

`EXPECTED_PATH_SEGMENT`. `::` 뒤에 구간이 될 수 있는 식별자, 문자열 리터럴, `true`·`false`·`null` 또는 괄호로 감싼 표현식이 없다. 오류 범위는 `::` 뒤의 토큰이다. 입력이 끝나거나 `::` 앞뒤에 공백이 있으면 `::`다. [경로 연산자](../path.md)

```ts
zsl.compile('${event::0}')
zsl.compile('${event :: severity}')
```

### ZslExpectedPathArgumentError

`EXPECTED_PATH_ARGUMENT`. `EXIST`의 괄호 안이 경로 하나가 아니거나, 목록 연산의 첫 인자가 괄호로 감싸지 않은 경로가 아니다. 오류 범위는 경로가 아닌 첫 인자다. `EXIST`의 경로 뒤에 인자가 더 있으면 그 둘째 인자이고, `EXIST`에 인자가 없으면 `EXIST(...)` 전체다. 목록 연산은 인자 수 오류보다 이 오류를 먼저 보고한다.

생성자는 `span` 뒤에 선택 인자 `syntaxName: string`을 받는다. 오류가 난 구문 이름이며 기본값은 `'EXIST'`다. 같은 이름의 속성에서 읽을 수 있다.

```ts
zsl.compile("${EXIST('event', 'severity')}")
zsl.compile("${COUNT('a')}")
```

### ZslMissingGroupClosingParenError

`MISSING_GROUP_CLOSING_PAREN`. 괄호로 묶은 표현식 뒤에 닫는 괄호 `)`가 없다.

```ts
zsl.compile('${(1}')
```

### ZslExpectedArgumentDelimiterError

`EXPECTED_ARGUMENT_DELIMITER`. 함수 인자 뒤에 쉼표 `,` 또는 닫는 괄호 `)`가 없다.

```ts
zsl.compile("${FORMAT_NUM(1 '0')}")
```

### ZslMissingConditionalColonError

`MISSING_CONDITIONAL_COLON`. 조건식의 참 분기 뒤에 콜론 `:`이 없다.

```ts
zsl.compile('${true ? 1}')
```

### ZslTrailingTokenError

`TRAILING_TOKEN`. 표현식 뒤에 해석되지 않은 토큰이 남아 있다.

```ts
zsl.compile('${1 2}')
```

### ZslUnterminatedTemplateExpressionError

`UNTERMINATED_TEMPLATE_EXPRESSION`. 템플릿 표현식이 시작된 뒤 문자열 밖에서 닫는 구분자 `}`를 만나기 전에 원문이 끝났다.

```ts
zsl.compile('값 ${1')
```

`compile()`은 표현식을 파싱하기 전에 템플릿 원문에서 표현식의 끝을 찾는다. 따옴표가 열린 채 원문이 끝나면 `UNTERMINATED_TEMPLATE_EXPRESSION`을 던진다. [`ZSL.compile()`](compile.md) · [언어 명세](../language.md)

## 검사와 평가 오류

`ZslValidationError`는 `ZslError<ZslIssue<'validation'>>`를 상속한다.

```ts
new ZslValidationError(issues: readonly ZslIssue<'validation'>[])
```

`issues`에는 직접 생성한 오류에 담을 검사·평가 오류 세부 항목을 전달한다. 구체 오류의 생성자는 `span: ZslIssue['span']`을 마지막 인자로 받고, 이 범위에 대한 검사·평가 오류 세부 항목 하나를 생성한다. 인자 수와 인자 타입 오류는 함수 이름과 필요한 인자 정보를 읽기 전용 속성으로 제공한다.

### ZslValidationError

`VALIDATION_ERROR`. 검사·평가 오류를 나타내는 분류 클래스다. 직접 생성할 때 이 코드를 사용한다.

```ts
new ZslValidationError([])
```

### ZslInvalidArgumentTypeError

`INVALID_ARGUMENT_TYPE`. 평가한 인자가 내장 함수가 요구하는 타입에 해당하지 않는다. `JOIN` 목록 연산의 구분자가 문자열이 아닐 때도 `functionName: 'JOIN'`, `expectedType: 'string'`으로 보고한다.

생성자는 아래 속성이 있는 객체를 `span` 앞에 받는다.

- `functionName: string`은 함수 또는 목록 연산의 이름이다.
- `expectedType: 'string' | 'number' | 'boolean' | 'string | number'`은 필요한 인자 타입이다. `FORMAT_NUM`에서 `'number'`는 유한한 `number`와 `bigint`를 포함한다. `'string | number'`는 `FORMAT_DATE`의 첫 인자에 쓰며 숫자는 `number`와 `bigint`를 포함한다.

```ts
zsl.compile('${FORMAT_NUM(1, false)}').evaluate()
```

### ZslInvalidArgumentCountError

`INVALID_ARGUMENT_COUNT`. 호출의 인자 수가 함수의 허용 범위를 벗어났다. 인스턴스에 [`timeZone` 옵션](zsl-options.md)이 있으면 `FORMAT_DATE`에 인자 두 개 또는 세 개가 필요하다. 이때 인자 수 오류의 세부 메시지는 "'FORMAT_DATE' 함수에는 인자가 2개 또는 3개 필요합니다."다. 옵션이 없으면 정확히 세 개가 필요하다.

목록 연산의 인자 수가 `COUNT` 1개, `JOIN`과 `CONTAINS` 2개와 다르면 파서가 보고한다. 목록 연산의 첫 인자가 괄호로 감싸지 않은 경로가 아니면 이 오류 대신 `EXPECTED_PATH_ARGUMENT`다. 오류 범위는 호출 전체다.

생성자는 아래 속성이 있는 객체를 `span` 앞에 받는다. 오류 인스턴스는 이 값을 같은 이름의 `readonly` 속성으로 공개한다.

- `functionName: string`은 함수 또는 목록 연산의 이름이다.
- `expectedArguments: number`는 허용하는 최대 인자 수다.
- `minimumArguments?: number`는 허용하는 최소 인자 수다. 생성자에서 생략하면 오류의 `minimumArguments`는 `expectedArguments`와 같다.
- `actualArguments: number`는 실제 인자 수다.

세부 메시지는 최소와 최대 인자 수가 같으면 "정확히 M개", 1개 차이면 "N개 또는 M개", 2개 이상 차이면 "N개 이상 M개 이하"로 안내한다.

```ts
zsl.compile('${FORMAT_NUM(1)}')
```

### ZslInvalidNumberFormatError

`INVALID_NUMBER_FORMAT`. `FORMAT_NUM`의 서식이 [허용 범위](../adr/0012-format-num-scope.md#허용-서식)를 벗어났다. 생성자는 서식 인자의 `span`을 받는다.

```ts
zsl.compile("${FORMAT_NUM(42670, 'MM/DD/YY')}").evaluate()
```

### ZslUnformattableNumberError

`UNFORMATTABLE_NUMBER`. 유효한 서식으로 `FORMAT_NUM`의 숫자를 표시할 수 없다. 생성자는 숫자 인자의 `span`을 받는다.

```ts
zsl.compile("${FORMAT_NUM(stats::value, '0')}").evaluate({
  stats: { value: 1e300 },
})
```

### ZslInvalidNumberValueError

`INVALID_NUMBER_VALUE`. `NUM`의 문자열 인자가 [문자열 형식](../functions/num.md#문자열-형식)에 맞지 않거나 변환한 값이 유한하지 않다. 생성자는 인자의 `span`을 받는다.

```ts
zsl.compile("${NUM('1,234')}").evaluate()
```

### ZslInvalidDateValueError

`INVALID_DATE_VALUE`. `FORMAT_DATE`의 첫 인자 또는 `DATE`의 인자가 올바른 날짜·시간 값이 아니다. 문자열은 [입력 형식](../functions/format-date.md#호출-형식)에 맞는 유효한 날짜·시간이어야 하고, `FORMAT_DATE`의 숫자는 절댓값이 `8640000000000000` 이하여야 한다. 생성자는 첫 번째 인자의 `span`을 받는다.

```ts
zsl
  .compile("${FORMAT_DATE('2026-02-29T05:30:00Z', 'yyyy-MM-dd', 'UTC')}")
  .evaluate()
```

### ZslInvalidDateFormatError

`INVALID_DATE_FORMAT`. `FORMAT_DATE`의 [출력 서식](../functions/format-date.md#출력-서식)이 유효하지 않다. 생성자는 두 번째 인자의 `span`을 받는다.

```ts
zsl
  .compile("${FORMAT_DATE('2026-11-27T05:30:00Z', 'yyyy-WW', 'UTC')}")
  .evaluate()
```

### ZslInvalidTimeZoneError

`INVALID_TIME_ZONE`. `FORMAT_DATE`의 출력 시간대가 `UTC` 또는 유효한 IANA 시간대 이름이 아니거나, 실행 환경이 지원하지 않는 이름이다. 생성자는 세 번째 인자의 `span`을 받는다.

```ts
zsl
  .compile("${FORMAT_DATE('2026-11-27T05:30:00Z', 'yyyy-MM-dd', 'Bad/Zone')}")
  .evaluate()
```

### ZslInvalidPathKeyTypeError

`INVALID_PATH_KEY_TYPE`. 경로의 계산 구간이 문자열이 아닌 값으로 평가됐다. 오류 범위는 괄호를 포함한 계산 구간이다. [경로 연산자](../path.md)

```ts
zsl.compile('${event::(1)}').evaluate()
```

### ZslInvalidPathResultError

`INVALID_PATH_RESULT`. 평가 중 경로의 최종값이 문자열, 불리언, `null`, 유한한 `number`, `bigint`에 해당하지 않는다. 오류 범위는 경로 전체다.

```ts
zsl.compile('${event::value}').evaluate({ event: { value: {} } })
```

### ZslInvalidListTargetError

`INVALID_LIST_TARGET`. 평가 중 목록 연산의 경로 값이 배열이 아니다. 경로를 조회할 수 없거나 값이 `null`인 경우도 포함된다. 오류 범위는 경로 전체다. [목록 연산](../path.md#목록-연산)

```ts
zsl.compile('${COUNT(event::ips)}').evaluate({ event: {} })
```

### ZslInvalidListItemError

`INVALID_LIST_ITEM`. 평가 중 `JOIN`이나 `CONTAINS`가 읽은 항목이 문자열, 불리언, `null`, 유한한 `number`, `bigint`에 해당하지 않는다. 오류 범위는 경로 전체다. [목록 연산](../path.md#목록-연산)

생성자는 아래 속성이 있는 객체를 `span` 앞에 받는다.

- `index: number`는 처음 발견한 허용되지 않는 항목의 인덱스다.

```ts
zsl
  .compile("${JOIN(event::users, ', ')}")
  .evaluate({ event: { users: [{ name: 'a' }] } })
```

### ZslInvalidConditionTypeError

`INVALID_CONDITION_TYPE`. 조건식의 조건을 평가한 값이 불리언이 아니다.

```ts
zsl.compile('${1 ? 2 : 3}').evaluate()
```

### ZslDivisionByZeroError

`DIVISION_BY_ZERO`. `/` 또는 `%`의 오른쪽 피연산자가 `0`, `-0`, `0n`이다. 오류 범위는 오른쪽 피연산자다.

```ts
zsl.compile('${1 / 0}').evaluate()
zsl.compile('${5 % 0}').evaluate()
```

### ZslNonFiniteArithmeticResultError

`NON_FINITE_ARITHMETIC_RESULT`. 산술 연산 결과를 `Number`로 변환한 값이 유한하지 않다.

```ts
zsl.compile('${' + '9'.repeat(308) + ' * 2}').evaluate()
```

### ZslInvalidArithmeticOperandTypeError

`INVALID_ARITHMETIC_OPERAND_TYPE`. 단항 `-`나 이항 `-`, `*`, `/`, `%`, 또는 문자열이 없는 `+`의 피연산자를 평가한 값이 `number`나 `bigint`에 해당하지 않는다. `+`는 한쪽 이상이 문자열이면 문자열을 연결하므로 두 피연산자 모두 문자열이 아닐 때만 이 오류가 발생한다. 오류 범위는 해당 피연산자이며, `+`에서는 왼쪽부터 첫 번째 비숫자 피연산자다.

```ts
zsl.compile('${1 + true}').evaluate()
zsl.compile("${'a' % 2}").evaluate()
zsl.compile("${-'a'}").evaluate()
```

### ZslInvalidComparisonOperandTypeError

`INVALID_COMPARISON_OPERAND_TYPE`. 크기 비교에 숫자 이외의 값이 나왔다. 오류 범위는 해당 피연산자다.

```ts
zsl.compile('${1 < null}').evaluate()
```

### ZslInvalidLogicalOperandTypeError

`INVALID_LOGICAL_OPERAND_TYPE`. 논리 연산에서 실제로 평가한 피연산자의 값이 불리언이 아니다.

```ts
zsl.compile('${true && 1}').evaluate()
```

[`ZSL.compile()`](compile.md) · [`Expression.evaluate()`](evaluate.md) · [언어 명세](../language.md)

## 입력과 길이 제한

아래 클래스는 `ZslError<never>`를 상속하며 `issues`가 빈 배열이다. 두 길이 초과 오류의 생성자는 `limit: number`를 받는다. `limit`은 읽기 전용 속성으로 제공되며 UTF-16 코드 단위로 센 한도를 나타낸다. `ZslInvalidSourceTypeError`의 생성자는 인자를 받지 않는다.

### ZslInvalidSourceTypeError

`INVALID_SOURCE_TYPE`. `compile()`, `tokenize()`, `diagnose()`, `checkPaths()`, `complete()`, `signatureHelp()`에 전달한 `source`가 문자열이 아니다.

```ts
Reflect.apply(zsl.compile, zsl, [null])
```

### ZslInputLengthLimitExceededError

`INPUT_LENGTH_LIMIT_EXCEEDED`. `compile()`이나 `tokenize()`에 전달한 템플릿 원문의 길이가 `maxInputLength`를 초과했다. `diagnose()`는 이 오류를 던지지 않고 진단으로 돌려준다. `checkPaths()`는 빈 배열을 돌려준다.

```ts
new ZSL({ maxInputLength: 1 }).compile('ab')
```

### ZslOutputLengthLimitExceededError

`OUTPUT_LENGTH_LIMIT_EXCEEDED`. 평가 중 다음 텍스트나 표현식 결과를 이어 붙인 누적 길이, 표현식 안의 `+` 문자열 연결 결과, 또는 `JOIN` 목록 연산의 결과가 `maxOutputLength`를 초과한다. `JOIN`은 결과를 출력하지 않아도 한도를 적용한다.

```ts
new ZSL({ maxOutputLength: 2 }).compile('abc').evaluate()
new ZSL({ maxOutputLength: 5 }).compile("${'abc' + 'def'}").evaluate()
```

[`ZslOptions`](zsl-options.md) · [`ZSL.compile()`](compile.md) · [`ZSL.tokenize()`](tokenize.md) · [`ZSL.diagnose()`](diagnose.md) · [`ZSL.checkPaths()`](check-paths.md) · [`ZSL.complete()`](complete.md) · [`ZSL.signatureHelp()`](signature-help.md) · [`Expression.evaluate()`](evaluate.md)

## 경로 진단

### UNKNOWN_PATH_KEY

`UNKNOWN_PATH_KEY`. 경로가 스키마에 없는 키를 가리킨다. 진단 범위는 처음 없는 키 구간이다. 대응하는 오류 클래스가 없고, 이 코드로 예외를 던지지 않는다. `checkPaths()`가 돌려주는 진단과 `attachZsl()`의 Warning 마커에 담긴다.

```ts
zsl.checkPaths('${event::sevrity}', [
  { name: 'event', fields: [{ name: 'severity' }] },
])
```

[`ZSL.checkPaths()`](check-paths.md) · [Monaco Editor 연동](monaco.md#경로-경고)

## AST 스냅샷 오류

### ZslUnsupportedExpressionNodeError

`UNSUPPORTED_EXPRESSION_NODE`. `ZslError<never>`를 상속한다. `getAstSnapshot()`이 지원하지 않는 종류의 표현식 노드를 만나면 이 오류를 던진다. 생성자는 인자를 받지 않고 `issues`는 빈 배열이다.

```ts
import { ZslUnsupportedExpressionNodeError } from '@rnd2/zsl'

const error = new ZslUnsupportedExpressionNodeError()
console.log(error.code) // 'UNSUPPORTED_EXPRESSION_NODE'
console.log(error.issues) // []
```

[`Expression.getAstSnapshot()`](ast-snapshot.md)

## 관련 항목

- [`ZslError`](zsl-error.md)
- [`ZslIssue`](zsl-issue.md)
- [코드로 오류 원인 판별](../adr/0003-error-classification-by-code.md)
