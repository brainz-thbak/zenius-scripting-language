# 공개 API

패키지 `@rnd2/zsl`은 `ZSL`, 함수 시그니처 표 `zslFunctionSignatures`와 오류 클래스를 내보낸다. `Expression`, `ZslCompleteOptions`, `ZslCompletion`, `ZslCompletionItem`, `ZslDiagnostic`, `ZslFunctionParameter`, `ZslFunctionSignature`, `ZslIssue`, `ZslOptions`, `ZslSchema`, `ZslSchemaField`, `ZslSignatureHelp`, `ZslToken`, `ZslTokenKind`, `ZslTokenError`, `ZslTokenErrorCode`는 타입으로 가져올 수 있다. [패키지 진입점](../src/zsl/index.ts)

각 공개 항목의 시그니처, 매개변수, 반환값과 예제는 [API 레퍼런스](api-reference/index.md)에서 확인한다.

## 실행 환경

ZSL의 실행 대상은 웹 브라우저와 Node.js다. 두 환경에 같은 공개 API와 표현식 평가 규칙을 적용한다.

- 웹 브라우저에서는 ESM 진입점을 사용한다.
- Node.js 24 이상에서는 ESM과 CommonJS 진입점을 제공한다. [패키지 설정](../package.json)

## AI 코딩 에이전트용 문서

패키지에는 설치한 버전과 일치하는 문서가 들어 있다. `node_modules/@rnd2/zsl/dist/llms.txt`는 문서 목록이고, 각 문서의 Markdown 원문은 `node_modules/@rnd2/zsl/dist/docs/`에 있다. EBNF 문법은 `node_modules/@rnd2/zsl/dist/spec/zsl.ebnf`에 있다.

ZSL을 사용하는 프로젝트의 `AGENTS.md`에 아래 내용을 추가하면 에이전트가 ZSL 코드를 작성하기 전에 설치된 버전의 문서를 읽는다.

```md
## ZSL

ZSL 표현식과 템플릿은 JavaScript가 아니다. ZSL 템플릿을 작성하거나 고치기 전에 `node_modules/@rnd2/zsl/dist/llms.txt`에서 관련 문서를 찾고, `node_modules/@rnd2/zsl/dist/docs/`의 해당 Markdown을 읽는다.
```

## 인스턴스 설정

`new ZSL(options?)`는 템플릿 원문의 `maxInputLength`, 평가 결과의 `maxOutputLength`, `FORMAT_DATE`의 기본 시간대인 `timeZone`을 받는다. 각 한도는 UTF-16 코드 단위로 센 길이의 최댓값이다. 문자열의 `length`와 같은 단위다. 인스턴스는 생성할 때 설정을 저장하며 같은 이름의 공개 `readonly` 속성에서 값을 읽을 수 있다.

각 한도를 생략하거나 `undefined`로 두면 입력은 16,384, 출력은 65,536 UTF-16 코드 단위를 기본값으로 적용한다. 한도를 직접 지정할 때는 0 이상의 안전한 정수를 전달한다. 한도가 조건을 충족하지 못하면 생성자가 `RangeError`를 던진다.

`timeZone`에는 `UTC` 또는 실행 환경이 지원하는 IANA 시간대 이름을 지정한다. 인스턴스는 이름을 IANA 목록의 대소문자로 맞추고 별칭은 그대로 보존한다. 예를 들어 `asia/seoul`은 `Asia/Seoul`로 읽힌다. 생략하거나 `undefined`로 두면 기본 시간대 없이 동작한다. 그 밖의 값이 조건을 충족하지 못하면 생성자가 `RangeError`를 던진다. [`ZslOptions`](api-reference/zsl-options.md)

생성자에 `null`, 배열 또는 `undefined` 이외의 원시값을 전달하면 `TypeError`를 던진다. [길이 제한 설정 ADR](adr/0005-instance-length-limit-options.md)

## 컴파일

`compile(source)`는 템플릿에 포함된 표현식을 파싱하고 검사해 `Expression`을 반환한다. 등록되지 않은 함수를 호출하는 등 문법에 어긋나면 `ZslSyntaxError` 계열의 오류를 던진다. 호출의 인자 수가 허용 범위를 벗어나면 `ZslInvalidArgumentCountError`를 던진다. `compile()`, `diagnose()`, `checkPaths()`는 인스턴스에 기본 시간대가 있을 때만 `FORMAT_DATE`의 인자 두 개 호출을 허용한다. [컴파일 메서드](../src/zsl/zsl.ts)

`compile()`은 입력이 문자열이면 원문 길이를 검사한 뒤 파싱한다. 문자열 이외의 값에는 `INVALID_SOURCE_TYPE`을 던진다. 원문이 `maxInputLength`를 초과하면 `INPUT_LENGTH_LIMIT_EXCEEDED`를 던진다.

## 평가

`evaluate(context?)`는 컴파일할 때 이스케이프를 처리한 텍스트와 각 표현식의 문자열 결과를 원문 순서대로 이어 붙인다. 같은 `Expression`을 여러 컨텍스트로 평가할 수 있다. 컨텍스트의 키는 경로 연산자, `EXIST`, 목록 연산이 조회할 경로의 첫 이름이다. 표현식에서 참조할 데이터가 없으면 컨텍스트를 생략하거나 `undefined`를 전달할 수 있으며, 이 경우 빈 객체로 평가한다. `null`, 배열 또는 `undefined` 이외의 원시값을 전달하면 `TypeError`를 던진다. 표현식의 평가 규칙을 충족하지 못하면 템플릿 원문 기준 소스 범위를 담은 `ZslValidationError`를 던진다. [Expression 클래스](../src/expression/expression.ts) · [평가 인터페이스](../src/expression/types.ts) · [언어 명세](language.md)

`Expression`은 컴파일한 `ZSL` 인스턴스의 `maxOutputLength`를 사용한다. 다음 텍스트나 표현식 결과를 이어 붙이면 누적 길이가 한도를 초과하는 경우 `OUTPUT_LENGTH_LIMIT_EXCEEDED`를 던지고 평가를 중단한다. 이 한도는 표현식 안의 각 `+` 문자열 연결 결과에도 적용된다. `JOIN` 목록 연산의 결과에도 적용된다. 연결 결과가 한도를 넘으면 최종 출력 길이와 관계없이 그 자리에서 `OUTPUT_LENGTH_LIMIT_EXCEEDED`를 던지고 평가를 중단한다.

`FORMAT_DATE`의 셋째 인자를 생략하면 `Expression`은 컴파일한 인스턴스의 기본 시간대를 사용한다. 셋째 인자가 있으면 그 값이 우선한다. [`FORMAT_DATE`](functions/format-date.md)

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL()
const expression = zsl.compile('test: {${4 + event::severity}}')

expression.evaluate({ event: { severity: 6 } }) // 'test: {10}'
expression.evaluate({ event: { severity: 8 } }) // 'test: {12}'
```

```ts
zsl.compile('${4 + 6}').evaluate() // '10'
```

## AST 조회

`getAstSnapshot()`은 호출할 때마다 템플릿 AST의 새 복사본을 반환한다. 복사본에는 이스케이프를 처리한 텍스트 구간과 원문 소스 범위를 가진 표현식 노드가 포함된다. 복사본의 변경은 원래 `Expression`의 평가나 다음 스냅샷에 영향을 주지 않는다. [Expression 클래스](../src/expression/expression.ts)

```ts
const snapshot = zsl.compile('값: ${42}').getAstSnapshot()

// [
//   { kind: 'text', value: '값: ' },
//   {
//     kind: 'expression',
//     expression: { kind: 'literal', value: 42, span: { start: 5, end: 7 } },
//   },
// ]
```

숫자 리터럴의 값은 `number | bigint`다. 소수점 없는 정수가 `Number.MAX_SAFE_INTEGER`를 초과하면 스냅샷에 `bigint`로 담긴다. 스냅샷에 `bigint`가 있으면 `JSON.stringify(snapshot)`은 `TypeError`를 던진다. JSON으로 직렬화할 때는 `JSON.stringify()`의 `replacer`로 `bigint`를 문자열로 바꿀 수 있다. [숫자 리터럴 규칙](language.md#리터럴)

단항 `-` 표현식은 `{ kind: 'unary', operator: '-', operand, span }` 노드로 담긴다. 숫자 리터럴 앞의 `-`도 같은 노드다. 예를 들어 `${-1}`의 표현식 노드는 값이 `1`인 `literal` 노드를 `operand`로 가진 `unary` 노드이며, `span`은 `-`의 시작부터 피연산자의 끝까지(`{ start: 2, end: 4 }`)다. 괄호로 감싼 `${(-1)}`의 범위는 괄호를 포함한 `{ start: 2, end: 6 }`이다. [단항 `-` 연산자 ADR](adr/0014-unary-minus-operator.md)

## 토큰 나누기

`tokenize(source)`는 쓰다 만 템플릿과 오류가 있는 템플릿도 원문 끝까지 토큰 배열(`readonly ZslToken[]`)로 나눈다. `compile()`과 같이 `source`가 문자열이 아니면 `INVALID_SOURCE_TYPE`을, 원문 길이가 인스턴스의 `maxInputLength`를 넘으면 `INPUT_LENGTH_LIMIT_EXCEEDED`를 던진다. 그 밖에는 문법 오류가 있어도 예외를 던지지 않는다. [토큰 나누기 레퍼런스](api-reference/tokenize.md) · [토큰 타입](api-reference/token.md)

- 각 토큰은 종류(`kind`, 16개 `ZslTokenKind`)와 템플릿 원문 기준 UTF-16 범위(`span`)를 담는다. 리터럴 값이나 이름 같은 파생 필드는 없으므로 원문은 `source.slice(span.start, span.end)`로 읽는다. 공백 토큰과 끝(`eof`) 토큰은 내지 않는다.
- 일반 텍스트, `\${` 이스케이프와 역슬래시 짝, `${...}` 표현식 구간 경계는 `compile()`과 같은 규칙으로 판단한다. 닫히지 않은 `${`는 `templateOpen`의 `terminated`가 `false`이고 `templateClose`가 없다. `string` 토큰도 닫는 따옴표 유무를 `terminated`에 담는다.
- 오류가 난 토큰도 원래 종류를 유지하고 `error: { code, span }`에 처음 만난 오류를 담는다. 종류를 알 수 없는 문자만 `error` 토큰이 되며 이어지는 `error` 토큰은 합치지 않는다.
- 토큰의 `span`과 `error.span`은 다를 수 있다. 문자열 `'a\qb'`에서 `error.span`은 `\q`만 가리킨다. `14.`이나 닫는 따옴표에 결합 문자가 붙는 경우처럼 글자 경계 오류가 읽은 범위를 넘으면 토큰의 `span`은 두 범위를 합친 전체를 가리킨다. 문자열 내부 오류가 먼저 발견된 경우 그 오류를 유지한다.
- 오류 범위가 다음 문자열의 여는 따옴표까지 닿으면 현재 토큰은 그 따옴표 앞에서 끝난다. 여는 따옴표부터 문자열 토큰을 읽으며, 이때 `error.span`은 현재 토큰의 `span`보다 넓을 수 있다.
- 식별자가 경로 키인지 함수 이름인지는 구분하지 않는다. `text` 토큰과 `error` 토큰은 여러 줄에 걸칠 수 있다.

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL()

zsl.tokenize('알림: ${event::')
// [
//   { kind: 'text', span: { start: 0, end: 4 } },
//   { kind: 'templateOpen', span: { start: 4, end: 6 }, terminated: false },
//   { kind: 'identifier', span: { start: 6, end: 11 } },
//   { kind: 'pathSeparator', span: { start: 11, end: 13 } },
// ]
```

## `@rnd2/zsl/monaco`

Monaco Editor에서 ZSL 템플릿을 편집하려면 ESM 진입점 `@rnd2/zsl/monaco`를 사용한다. 앱에 `monaco-editor` 0.57.0 이상 1.0.0 미만을 설치하고, `registerZslLanguage(monaco)`에 앱에서 사용하는 Monaco 객체를 전달한다.

에디터 옵션에 `language: 'zsl'`과 `'semanticHighlighting.enabled': true`를 설정한다. ZSL 완성 후보만 보이려면 `wordBasedSuggestions: 'off'`도 둔다. 이 옵션은 같은 페이지의 다른 Monaco 에디터에도 적용된다.

```ts
import * as monaco from 'monaco-editor'
import { attachZsl, registerZslLanguage } from '@rnd2/zsl/monaco'

registerZslLanguage(monaco)

const editor = monaco.editor.create(container, {
  value: '알림: ${event::severity}',
  language: 'zsl',
  'semanticHighlighting.enabled': true,
  wordBasedSuggestions: 'off',
})
const diagnostics = attachZsl(monaco, editor, {
  getSchema: () => [{ name: 'event', fields: [{ name: 'severity' }] }],
})
```

`attachZsl(monaco, editor)`는 현재 모델과 편집 중인 원문을 진단해 밑줄과 메시지를 표시한다. `diagnostics.dispose()`를 호출하거나 에디터를 해제하면 연결의 구독과 마커가 정리된다. 사용자 지정 `ZSL` 인스턴스를 쓰는 경우 두 함수에 같은 `{ zsl }` 옵션을 넘겨 하이라이트·완성과 진단에 같은 입력 한도를 적용할 수 있다. [Monaco 연동 레퍼런스](api-reference/monaco.md#attachzsl)

`attachZsl()`에 `getSchema`와 `checkPaths: true`를 넘기면 스키마에 없는 경로에 경고 마커를 함께 표시한다. 스키마를 바꾼 뒤에는 반환값의 `refresh()`를 불러 편집 없이 마커를 갱신한다. [Monaco 연동 레퍼런스](api-reference/monaco.md#경로-경고)

`registerZslLanguage()`가 등록한 제공자는 [`complete()`](#완성)로 피연산자 자리의 함수 이름과 경로 키를 완성한다. 키 후보를 사용하려면 `attachZsl()`에 `getSchema`를 넘긴다. 모델 원문이 입력 한도를 넘거나, `:`가 트리거한 요청인데 커서 바로 앞 두 글자가 `::`가 아니면 `getSchema()`를 부르지 않고 빈 결과를 돌려준다. 그 밖의 요청마다 모델의 `getSchema()`를 호출한다. `::`로 끝나는 후보를 선택하면 하위 키 완성을 다시 요청한다. 하위 키가 없으면 ZSL 후보는 없다. 에디터마다 다른 스키마를 쓰려면 모델을 따로 만든다. 경량 진입점 `monaco-editor/editor`를 쓰면 제안 위젯을 켜는 `suggestController.js`를 먼저 불러온다. [Monaco 연동 레퍼런스](api-reference/monaco.md#완성-제공자)

같은 등록의 시그니처 제공자는 [`signatureHelp()`](#시그니처-도움말)로 커서를 감싼 호출의 인자 목록과 현재 인자를 보여 준다. `(`나 `,`를 입력하면 Monaco가 도움말을 요청하고, 표시할 결과가 있으면 위젯을 연다. `)`를 입력하면 위젯이 열려 있거나 도움말 요청이 처리 중일 때만 다시 요청한다. 마우스로 인자 안을 클릭할 때는 열지 않으므로 <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd>로 연다. 모델 원문이 입력 한도를 넘으면 원문을 읽지 않는다. 경량 진입점을 쓰면 `monaco-editor/features/parameterHints/register`를 불러온다. [Monaco 연동 레퍼런스](api-reference/monaco.md#시그니처-제공자)

같은 `@rnd2/zsl/monaco` 모듈 인스턴스에서 같은 `monaco.languages`에 다시 등록하면 semantic tokens 제공자, 완성 제공자, 시그니처 제공자를 교체한다. 어댑터 모듈이 새 인스턴스로 다시 평가되면 이전 등록을 알지 못해 이전 semantic tokens 제공자·완성 제공자·시그니처 제공자와 Monarch 설정 구독이 남으므로, 같은 monaco에는 한 모듈 인스턴스에서 등록한다. 현재 등록의 반환값에서 `dispose()`를 호출하면 semantic tokens 제공자, 완성 제공자, 시그니처 제공자가 해제된다. 언어 id와 Monarch 토크나이저는 Monaco에 남는다. 토큰 종류와 색 지정 방법은 [Monaco 연동 레퍼런스](api-reference/monaco.md)를 참고한다.

## 오류와 진단

`ZslError`는 `Error`를 상속한다. `ZslSyntaxError`와 `ZslValidationError`는 각각 `ZslError`를 상속한다. `instanceof`는 같은 패키지 진입점에서 가져온 오류 클래스의 상속 관계를 확인할 때 사용한다. [공통 오류 클래스](../src/exception/zsl-error.ts)

- 오류 원인은 고정 문자열인 `code`로 판별한다. ESM과 CommonJS 진입점은 같은 오류에 같은 `code`를 제공한다. 예를 들어 `ZslDivisionByZeroError`의 코드는 `DIVISION_BY_ZERO`다. 분류 클래스의 기본 코드는 각각 `SYNTAX_ERROR`와 `VALIDATION_ERROR`다. [문법 오류 클래스](../src/exception/syntax-error.ts) · [검사와 평가 오류 클래스](../src/exception/validation-error.ts)
- `issues`는 오류 세부 항목 배열이다. 각 `ZslIssue`는 세부 항목의 `kind`, 상세 `message`, 소스 `span`을 담는다. 각 오류는 세부 항목 배열을 복사한다. 일반 세부 항목 객체와 일반 `span` 객체는 복사하고, 사용자 정의 세부 항목 인스턴스는 전달받은 인스턴스를 보관한다. 범위는 템플릿 원문에서 0부터 시작하는 UTF-16 코드 단위 오프셋이다. `start`를 포함하고 `end`를 제외한다. [오류 세부 항목 타입](../src/exception/types.ts)
- `UNEXPECTED_CHARACTER`의 `span`은 표현식 구간 내에서 오류를 일으킨 문자소 전체를 가리킨다. 결합 문자가 숫자, 연산자, 공백 등에 붙어 있으면 해당 문자도 범위에 포함한다.
- `INVALID_SOURCE_TYPE`, `INPUT_LENGTH_LIMIT_EXCEEDED`, `OUTPUT_LENGTH_LIMIT_EXCEEDED` 오류의 `issues`는 빈 배열이다. 두 길이 초과 오류는 적용된 한도를 `limit`에 담는다.
- 인자 수와 타입 오류는 `functionName`을 제공한다. 인자 수 오류에는 최소 `minimumArguments`, 최대 `expectedArguments`, 실제 인자 수 `actualArguments`가 있다. 인자 타입 오류의 `expectedType`은 필요한 인자 타입이며, 문자열과 숫자를 모두 받는 `FORMAT_DATE`의 첫 인자는 `'string | number'`다. [오류 클래스와 코드](api-reference/error-codes.md)

지원하지 않는 표현식 노드가 AST에 있으면 `getAstSnapshot()`은 `ZslUnsupportedExpressionNodeError`를 던진다. 오류 코드는 `UNSUPPORTED_EXPRESSION_NODE`이며 `issues`는 빈 배열이다. [AST 오류 클래스](../src/exception/unsupported-expression-node-error.ts)

### 진단

`diagnose(source)`는 컴파일·검사 오류를 예외 대신 진단 배열(`readonly ZslDiagnostic[]`)로 돌려준다. 에디터가 오류 위치에 밑줄을 그릴 때 쓴다. [진단 레퍼런스](api-reference/diagnose.md) · [진단 타입](../src/exception/types.ts)

- 각 진단은 `{ code, message, span }`이다. `code`는 오류의 `code`, `message`와 `span`은 오류 세부 항목의 값이다. 입력 길이 초과 진단의 `message`는 오류의 `message`이고 `span`은 한도를 넘은 범위다. `ZslIssue`의 `kind`는 담지 않는다.
- `${...}` 구간마다 첫 오류 하나를 원문 순서로 낸다. 오류가 없으면 빈 배열이다. 한 구간 안의 두 번째 오류는 보고하지 않는다.
- `${...}` 구간에서 난 오류라면 첫 진단은 `compile()`이 던지는 오류와 `code`·`span`이 같다. 입력 길이 초과는 `code`만 같다. 한 구간 안의 오류 순서도 `compile()`과 같다.
- 컴파일·검사 단계의 오류만 보고한다. `evaluate()`에서 나는 오류는 다루지 않는다.
- 원문 길이가 `maxInputLength`를 넘으면 파싱하지 않고 `INPUT_LENGTH_LIMIT_EXCEEDED` 진단 하나만 `[maxInputLength, source.length)` 범위로 돌려준다. 원문의 다른 오류는 보고하지 않는다. `source`가 문자열이 아니면 `INVALID_SOURCE_TYPE`을 던진다.
- 문법·검사 오류만 진단으로 바꾼다. 그 밖의 예외는 엔진 내부 오류이므로 호출을 멈추고 원래 예외를 그대로 던진다.

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL()

zsl.diagnose('${a} ${1 +} ${2 *}').map(({ code, span }) => [code, span])
// [
//   ['MISSING_CALL_OPENING_PAREN', { start: 2, end: 3 }],
//   ['MISSING_OPERAND', { start: 10, end: 10 }],
//   ['MISSING_OPERAND', { start: 17, end: 17 }],
// ]
```

### 경로 검사

`checkPaths(source, schema)`는 스키마에 없는 키를 가리키는 경로를 진단 배열(`readonly ZslDiagnostic[]`)로 돌려준다. `diagnose()`는 경로를 검사하지 않는다. [경로 검사 레퍼런스](api-reference/check-paths.md)

- 진단의 `code`는 `UNKNOWN_PATH_KEY`, `span`은 처음 없는 키 구간의 원문 범위다. 진단은 원문 순서다.
- 넘기는 스키마의 목록은 그 위치의 키 전부여야 한다. `fields`를 생략한 키 아래는 모름이며 보고하지 않는다.
- 키는 평가와 같이 찾는다. `EXIST`와 `??`를 포함한 모든 정적 경로를 검사한다. 계산 구간 뒤의 키는 검사하지 않고, 파싱·검사 오류가 있는 `${}` 구간은 건너뛴다.
- 원문 길이가 `maxInputLength`를 넘거나 `schema`가 `undefined`면 빈 배열이다. `source`가 문자열이 아니면 `INVALID_SOURCE_TYPE`을, 읽은 스키마 노드의 모양이 맞지 않으면 `TypeError`를 던진다.

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL()
const schema = [{ name: 'event', fields: [{ name: 'severity' }] }]

zsl
  .checkPaths('${event::sevrity}', schema)
  .map(({ code, span }) => [code, span])
// [['UNKNOWN_PATH_KEY', { start: 9, end: 16 }]]
```

## 완성

`complete(source, offset, { schema })`는 템플릿 표현식의 함수 이름과 경로 키를 완성한다. 결과 `{ span, items }`의 모든 후보가 같은 `span`을 바꾼다. 후보가 없으면 범위는 `[offset, offset)`이다. [완성 레퍼런스](api-reference/complete.md)

- 피연산자 자리에서는 최상위 키, 등록 함수, 전용 구문 순으로 후보를 낸다. 키는 스키마 순서, 함수는 등록 순서, 전용 구문은 `EXIST`, `COUNT`, `JOIN`, `CONTAINS` 순서다. 구간 오른쪽에 `::`가 붙었거나 이 전용 구문의 첫 인자가 시작하는 자리에서는 키만 제안한다. 구간 뒤의 다음 토큰이 `(`이면 함수만 제안한다. 다만 경로만 받는 첫 인자 자리에서 다음 토큰이 `(`이면 후보가 없다. `${EXIST(CO|(1))}`가 이 경우다. 편집 중인 이름이 없고 다음 토큰이 이미 피연산자를 시작하면 후보가 없다. `${1 + | 2}`, `${1+| -2}`가 이 경우다. 자리별 세부 조건은 [완성 레퍼런스](api-reference/complete.md#피연산자-자리)에 있다.
- `::` 바로 뒤나 `::`에 붙은 편집 중 구간에서는 정적 경로의 하위 키를 제안한다. 앞 구간과 `::` 사이에 공백이 없어야 하며, 오른쪽에 붙은 토큰에 따라 후보가 없는 경우는 [완성 레퍼런스](api-reference/complete.md#-뒤-경로-자리)에 있다. 키 후보는 `kind: 'pathKey'`이며 스키마 이름을 `key`에 담는다. 최상위 키의 `text`에는 `::`를 붙인다. 바로 오른쪽에 `::`가 있으면 키 원문만 넣는다.
- 함수와 전용 구문 후보는 `kind: 'function'`이다. `text`에 함수 이름을 담고 `key`는 없다. 키와 함수 이름은 대소문자를 무시한 앞부분 일치로 거른다.
- 스키마를 생략하면 함수 후보를 낼 수 있다. 키를 낼 수 있는 자리에서만 [`ZslSchema`](api-reference/schema.md)를 읽는다. 읽은 노드가 잘못되면 `TypeError`를 던진다.
- 원문 길이가 `maxInputLength`를 넘으면 원문을 읽지 않고 빈 결과를 돌려준다. `source`가 문자열이 아니면 `INVALID_SOURCE_TYPE`, `offset`이 `0` 이상 `source.length` 이하의 정수가 아니면 `RangeError`를 던진다.

```ts
import { ZSL } from '@rnd2/zsl'

const zsl = new ZSL()
const schema = [
  { name: 'event', fields: [{ name: 'severity' }, { name: '감시설정명' }] },
]

zsl.complete('${event::', 9, { schema }).items.map(({ text }) => text)
// ['severity', "'감시설정명'"]

zsl.complete('${for', 5).items.map(({ text }) => text)
// ['FORMAT_NUM', 'FORMAT_DATE']
```

## 시그니처 도움말

`signatureHelp(source, offset)`는 커서를 감싼 함수 호출의 시그니처와 커서가 있는 인자의 위치를 `{ signature, activeParameter }`로 돌려준다. 감싼 호출이 없으면 `undefined`다. [시그니처 도움말 레퍼런스](api-reference/signature-help.md)

- `signature`는 `{ name, description, parameters: [{ name, description }] }`이고 `zslFunctionSignatures`에 있는 같은 객체다. 인자 이름은 [함수 문서](functions.md)의 호출 형식 이름이고 설명은 마크다운 없는 평문이다.
- 인자 목록에는 생략 가능한 인자도 들어 있다. `FORMAT_DATE`의 `timeZone` 설명에는 인스턴스에 기본 시간대가 있을 때만 생략할 수 있다고 표시한다.
- `activeParameter`는 그 호출의 괄호 깊이에서 커서 앞에 있는 `,`의 수다. 문자열 안이나 안쪽 괄호 안의 `,`는 세지 않는다. 인자 수 이상이어도 그대로 돌려준다.
- 이름 뒤의 `(`가 호출 괄호다. 묶음 괄호와 경로 계산 구간 괄호 안은 바깥 호출의 같은 인자로 본다. 호출 가능한 이름이 아닌 호출 괄호(`${num(|`, `${event::NUM(|`, `${FORMAT_NUM(한NUM(|`)에 닿거나 표현식 밖이면 `undefined`다.
- 커서 앞에서 닫힌 호출은 건너뛴다. `${FORMAT_NUM(NUM(1)|, "0")}`에서는 바깥 호출인 `FORMAT_NUM`의 시그니처와 `activeParameter: 0`을 돌려준다. `${NUM(1)|`에서는 커서를 감싼 호출이 없어 `undefined`를 돌려준다.
- 원문 길이가 `maxInputLength`를 넘으면 원문을 읽지 않고 `undefined`를 돌려준다. `source`가 문자열이 아니면 `INVALID_SOURCE_TYPE`, `offset`이 `0` 이상 `source.length` 이하의 정수가 아니면 `RangeError`를 던진다.

`zslFunctionSignatures`는 호출 가능한 이름 순서(`FORMAT_NUM`, `FORMAT_DATE`, `NUM`, `DATE`, `EXIST`, `COUNT`, `JOIN`, `CONTAINS`)의 얼린 시그니처 배열이다. 커서 위치 없이 함수 목록과 설명을 보여 줄 때 쓴다.

```ts
import { ZSL, zslFunctionSignatures } from '@rnd2/zsl'

const zsl = new ZSL()

zsl.signatureHelp('${FORMAT_NUM(event::count, ', 27)
// { signature: { name: 'FORMAT_NUM', … }, activeParameter: 1 }

zsl.signatureHelp('${NUM(1)', 8) // undefined

zslFunctionSignatures.length // 8
```
