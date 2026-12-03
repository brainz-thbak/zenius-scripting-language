export interface PlaygroundInput {
  source: string
  context: string
}

interface Sample {
  id: string
  name: string
  description: string
  input: PlaygroundInput
}

export const samples: readonly [Sample, ...Sample[]] = [
  {
    id: 'service',
    name: '서비스 알림',
    description: 'GET과 삼항 연산으로 상태 메시지 만들기',
    input: {
      source: [
        "서비스: ${GET('service', 'name')}",
        "상태: ${GET('service', 'healthy') ? '정상' : '점검 필요'}",
        "응답 시간: ${GET('service', 'latencyMs') ?? 0} ms",
      ].join('\n'),
      context: JSON.stringify(
        { service: { name: 'API Gateway', healthy: false, latencyMs: 240 } },
        null,
        2,
      ),
    },
  },
  {
    id: 'fallback',
    name: '기본값 적용',
    description: '값이 없을 때 ??로 기본값 선택하기',
    input: {
      source: "담당자: ${GET('event', 'assignee') ?? '미지정'}",
      context: JSON.stringify({ event: { assignee: null } }, null, 2),
    },
  },
  {
    id: 'number-format',
    name: '숫자 서식',
    description: 'FORMAT_NUM으로 천 단위 구분과 소수 자릿수 지정하기',
    input: {
      source: [
        "탐지 건수: ${FORMAT_NUM(GET('alert', 'count') ?? 0, '#,##0')}건",
        "위험 점수: ${FORMAT_NUM(GET('alert', 'riskScore'), '0.00')}",
      ].join('\n'),
      context: JSON.stringify(
        { alert: { count: 12345, riskScore: 12.5 } },
        null,
        2,
      ),
    },
  },
  {
    id: 'date-format',
    name: '날짜 서식',
    description: 'FORMAT_DATE로 이벤트 시각을 서울 시간으로 표시하기',
    input: {
      source:
        "발생 시각: ${GET('event', 'occurredAt') == null ? '미확인' : FORMAT_DATE(GET('event', 'occurredAt'), 'yyyy-MM-dd HH:mm', 'Asia/Seoul')}",
      context: JSON.stringify(
        { event: { occurredAt: '2026-11-27T05:30:00Z' } },
        null,
        2,
      ),
    },
  },
  {
    id: 'negative',
    name: '음수와 부호 반전',
    description: '단항 -로 감소량과 음수 소수 표시하기',
    input: {
      source: [
        "변화량: ${-GET('metric', 'drop')}",
        "보정 후: ${GET('metric', 'value') - -GET('metric', 'drop')}",
        '오차: ${-0.0000001}',
      ].join('\n'),
      context: JSON.stringify({ metric: { value: 120, drop: 15 } }, null, 2),
    },
  },
  {
    id: 'precision',
    name: '큰 정수와 소수',
    description: '안전 정수 범위를 넘는 값 확인하기',
    input: {
      source: '${9007199254740992}, ${9007199254740993}\n${0.0000001}',
      context: '{}',
    },
  },
  {
    id: 'error',
    name: '오류 위치 찾기',
    description: '0으로 나누고 진단 범위 확인하기',
    input: {
      source: '계산: ${12 / 0}',
      context: '{}',
    },
  },
]

export const quickReference = [
  {
    notation: '${…}',
    name: '표현식 삽입',
    description: '템플릿 중괄호 안의 표현식을 평가해 문자열에 삽입합니다.',
    example: '합계: ${4 + 6}',
  },
  {
    notation: '-',
    name: '부호 반전',
    description:
      '숫자의 부호를 바꿉니다. 연달아 쓰려면 -(-1)처럼 괄호로 감쌉니다.',
    example: "${-GET('metric', 'drop')}",
  },
  {
    notation: 'GET',
    name: '컨텍스트 조회',
    description:
      '첫 인자는 컨텍스트의 키입니다. 이어지는 문자열은 중첩 속성의 경로입니다.',
    example: "${GET('service', 'name')}",
  },
  {
    notation: 'FORMAT_NUM',
    name: '숫자 서식',
    description: '숫자를 지정한 서식의 문자열로 표시합니다.',
    example: "${FORMAT_NUM(1234.5, '#,##0.00')}",
  },
  {
    notation: 'FORMAT_DATE',
    name: '날짜 서식',
    description: '날짜와 시간을 지정한 시간대와 서식으로 표시합니다.',
    example:
      "${FORMAT_DATE('2026-11-27T05:30:00Z', 'yyyy-MM-dd HH:mm', 'Asia/Seoul')}",
  },
  {
    notation: '? :',
    name: '조건 선택',
    description:
      '조건이 참이면 물음표 뒤의 식을, 거짓이면 콜론 뒤의 식을 평가합니다.',
    example: "${true ? '정상' : '점검 필요'}",
  },
  {
    notation: '??',
    name: '기본값 선택',
    description: '왼쪽 값이 null이면 오른쪽 값을 사용합니다.',
    example: "${null ?? '미지정'}",
  },
] as const
