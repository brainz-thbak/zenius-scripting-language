# 0041 `FORMAT_DATE`의 자유 서식과 기본 시간대

이 ADR은 다음 결정을 대체하거나 보완한다. 나머지 결정은 그대로 적용한다.

- [ADR 0017](0017-remove-get-error-classes.md)의 "내장 함수는 고정 인자 수만 정한다"를 `timeZone` 옵션이 있는 인스턴스의 `FORMAT_DATE`에 한해 대체한다.
- [ADR 0040](0040-format-date-epoch-milliseconds.md)의 "`FORMAT_DATE`의 인자 수는 세 개이며 `timeZone`은 필수다"를 대체한다.
- [alpha.18 로드맵](../roadmap/0.1.0-alpha/alpha.18.md)의 출력 서식 "공백, `-`, `/`, `:`, `.`을 구분자로 쓸 수 있다"를 대체한다.
- [ADR 0011](0011-excel-format-compatibility.md)의 Excel 서식 호환성은 `FORMAT_NUM`에 적용한다. `FORMAT_DATE`의 서식 문법은 이 ADR을 따른다.
- [ADR 0038](0038-function-signature-help.md)의 시그니처 인자 목록은 생략할 수 있는 인자도 담는다.

## 배경

`FORMAT_DATE`의 서식은 토큰 7개와 구분자 5개만 받아 `yyyy년 MM월 dd일` 같은 문구를 한 번에 쓸 수 없다. Zenius SIEM의 이벤트 메시지는 발생 시각을 `MM월DD일 HH시mm분`(Moment 서식)으로 표시한다.

`timeZone`은 필수라서 템플릿 작성자가 매번 시간대를 적는다. 필수로 둔 근거는 기본값이 UTC이면 어긋난 시각이 오류 없이 나간다는 것이다. 앱이 시간대를 명시적으로 정하면 이 위험이 없다.

## 결정

### 서식 문법

서식 문법과 토큰 이름은 date-fns를 따르고, 지원 토큰은 그 일부다.

- ASCII 영문자는 예약 글자다. 같은 글자가 이어진 구간 하나가 토큰 하나다.
- 지원 토큰은 `yyyy`, `yy`, `M`, `MM`, `d`, `dd`, `H`, `HH`, `m`, `mm`, `s`, `ss`, `SSS`다. `yy`는 연도 절댓값의 끝 두 자리다.
- 그 밖의 영문자 구간은 `INVALID_DATE_FORMAT`이다.
- 영문자와 작은따옴표가 아닌 글자는 그대로 출력한다.
- 작은따옴표로 감싼 구간은 그대로 출력한다. `''`는 따옴표 구간 안팎 어디서나 작은따옴표 하나다. 닫히지 않은 따옴표는 `INVALID_DATE_FORMAT`이다.
- 토큰이 하나 이상 있어야 한다.

### 기본 시간대

- `ZslOptions`에 `timeZone?: string | undefined`를 둔다. 생략하거나 `undefined`를 전달하면 기본 시간대가 없다. 생성자는 그 밖의 값을 호출 인자와 같은 규칙으로 검사한다. 값이 문자열이 아니거나 실행 환경이 지원하는 유효한 시간대 이름이 아니면 `RangeError`를 던진다.
- 인스턴스는 `readonly timeZone?: string | undefined`를 공개한다. 값은 IANA 목록의 표기로 대소문자를 맞춘 것이며 별칭은 풀지 않는다.
- 이 옵션이 있는 인스턴스의 `FORMAT_DATE`는 인자 두 개 또는 세 개를 받는다. 셋째 인자가 옵션보다 우선한다. 셋째 인자의 `null`은 생략이 아니라 타입 오류다.
- 옵션이 없는 인스턴스는 인자 세 개가 필요하다.
- 실행 환경의 시간대는 읽지 않는다.
- 설정은 함수 인자로 컴파일 검사 경로와 평가 경로에 전달한다. 전역 상태를 두지 않는다. AST에는 원문에 없는 인자를 넣지 않는다.

### 인자 수 오류

- `ZslInvalidArgumentCountError`에 생성자 선택 입력과 `readonly minimumArguments: number`를 둔다. 인자 수가 고정된 호출에서는 `expectedArguments`와 같다.
- `expectedArguments`는 받을 수 있는 최대 개수다. `minimumArguments`가 더 작으면 메시지는 "'FORMAT_DATE' 함수에는 인자가 2개 또는 3개 필요합니다."다.

## 근거와 결과

date-fns 문법은 영문자를 모두 예약하므로 `YYYY`나 `DD` 같은 오타가 조용히 출력되지 않고 오류가 된다. 그 대신 영어 문구는 작은따옴표로 감싸야 한다. Excel이나 Moment에서 쓰던 `DD`, `YYYY`, 큰따옴표 문구는 그대로 옮길 수 없다. 모르는 글자를 그대로 출력하는 방식은 오타를 잡지 못해 택하지 않았다.

지금 유효한 서식은 같은 결과를 낸다. 예외는 `MMMM`처럼 같은 토큰을 붙여 반복한 서식이다. `0303`을 출력하던 서식이 `INVALID_DATE_FORMAT`이 되므로 릴리스 설명에 호환성 변경으로 적는다.

요일과 오전·오후 토큰은 언어별 이름 규칙이 필요해 두지 않는다. 해당 글자는 지금 오류이므로 나중에 더해도 기존 서식의 결과가 바뀌지 않는다.

기본 시간대를 쓰면 같은 템플릿의 결과가 인스턴스 설정에 따라 다르다. 컴파일 때 셋째 인자를 AST에 채우면 수정 범위가 작지만 `getAstSnapshot()`에 원문에 없는 인자가 드러나 택하지 않았다.
