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
    description: '경로와 삼항 연산으로 상태 메시지 만들기',
    input: {
      source: [
        '서비스: ${service::name}',
        "상태: ${service::healthy ? '정상' : '점검 필요'}",
        '응답 시간: ${service::latencyMs ?? 0} ms',
        '심각도: ${severityLabel::(FORMAT_NUM(event::severity, "#")) ?? \'알 수 없음\'}',
      ].join('\n'),
      context: JSON.stringify(
        {
          service: { name: 'API Gateway', healthy: false, latencyMs: 240 },
          event: { severity: 6 },
          severityLabel: { '6': '위험', '5': '주의' },
        },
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
      source: "담당자: ${event::assignee ?? '미지정'}",
      context: JSON.stringify({ event: { assignee: null } }, null, 2),
    },
  },
  {
    id: 'number-format',
    name: '숫자 서식',
    description: 'FORMAT_NUM으로 천 단위 구분과 소수 자릿수 지정하기',
    input: {
      source: [
        "탐지 건수: ${FORMAT_NUM(alert::count ?? 0, '#,##0')}건",
        "위험 점수: ${FORMAT_NUM(alert::riskScore, '0.00')}",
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
        "발생 시각: ${event::occurredAt == null ? '미확인' : FORMAT_DATE(event::occurredAt, 'yyyy-MM-dd HH:mm', 'Asia/Seoul')}",
      context: JSON.stringify(
        { event: { occurredAt: '2026-11-27T05:30:00Z' } },
        null,
        2,
      ),
    },
  },
  {
    id: 'conversion',
    name: '문자열 값 비교',
    description: 'NUM과 DATE로 문자열 숫자와 시각을 비교하고 계산하기',
    input: {
      source: [
        "탐지 규모: ${NUM(alert::count) >= 100 ? '대량' : '일반'}",
        '처리 시간: ${(DATE(alert::closedAt) - DATE(alert::openedAt)) / 60000}분',
      ].join('\n'),
      context: JSON.stringify(
        {
          alert: {
            count: '250',
            openedAt: '2026-11-27T14:30:00+09:00',
            closedAt: '2026-11-27T05:45:00Z',
          },
        },
        null,
        2,
      ),
    },
  },
  {
    id: 'list',
    name: '목록 다루기',
    description: 'COUNT, JOIN, CONTAINS로 IP 목록을 세고 잇고 찾기',
    input: {
      source: [
        "출발지 IP ${COUNT(alert::ips)}개: ${JOIN(alert::ips, ', ')}",
        "감시 대상 포함: ${CONTAINS(alert::ips, '192.0.2.2') ? '예' : '아니요'}",
        "태그: ${EXIST(alert::tags) ? JOIN(alert::tags, ' / ') : '없음'}",
      ].join('\n'),
      context: JSON.stringify(
        {
          alert: {
            ips: ['192.0.2.1', '192.0.2.2', '198.51.100.7'],
            tags: ['외부', '반복'],
          },
        },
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
        '변화량: ${-metric::drop}',
        '보정 후: ${metric::value - -metric::drop}',
        '오차: ${-0.0000001}',
      ].join('\n'),
      context: JSON.stringify({ metric: { value: 120, drop: 15 } }, null, 2),
    },
  },
  {
    id: 'remainder-concat',
    name: '나머지와 문자열 연결',
    description: '%로 나머지를 구하고 +로 문자열 이어 붙이기',
    input: {
      source: [
        "${'남은 좌석: ' + seat::total % seat::perRow + '석'}",
        "${'담당자: ' + (event::assignee ?? '미지정')}",
      ].join('\n'),
      context: JSON.stringify(
        { seat: { total: 47, perRow: 10 }, event: { assignee: null } },
        null,
        2,
      ),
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
    description: '0으로 나누고 오류 범위 확인하기',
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
    example: '${-metric::drop}',
  },
  {
    notation: '%',
    name: '나머지',
    description:
      '왼쪽 값을 오른쪽 값으로 나눈 나머지입니다. 결과의 부호는 왼쪽 값을 따릅니다.',
    example: '${47 % 10}',
  },
  {
    notation: '+',
    name: '문자열 연결',
    description:
      '한쪽이 문자열이면 다른 쪽 값을 템플릿 출력과 같은 문자열로 바꿔 이어 붙입니다.',
    example: "${'건수 ' + 3}",
  },
  {
    notation: '::',
    name: '컨텍스트 조회',
    description:
      '첫 이름은 컨텍스트의 키이고 ::로 중첩 속성을 이어 씁니다. 공백이 든 키는 따옴표로 감쌉니다.',
    example: '${service::name}',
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
    notation: 'NUM',
    name: '숫자 변환',
    description:
      '숫자를 나타내는 문자열을 숫자로 바꿉니다. 숫자는 그대로 반환합니다.',
    example: "${NUM('42') > 5}",
  },
  {
    notation: 'DATE',
    name: '날짜 변환',
    description:
      'ISO 날짜·시간 문자열을 UTC 에포크 밀리초 숫자로 바꿔 비교와 시간 차 계산에 씁니다.',
    example:
      "${DATE('2026-11-27T05:30:00Z') == DATE('2026-11-27T14:30:00+09:00')}",
  },
  {
    notation: 'COUNT',
    name: '항목 수',
    description:
      '경로의 배열 항목 수를 셉니다. 경로가 없거나 배열이 아니면 오류입니다.',
    example: '${COUNT(alert::ips)}',
  },
  {
    notation: 'JOIN',
    name: '항목 이어 붙이기',
    description: '경로의 배열 항목을 구분자로 이어 붙인 문자열을 만듭니다.',
    example: "${JOIN(alert::ips, ', ')}",
  },
  {
    notation: 'CONTAINS',
    name: '항목 포함 확인',
    description: '경로의 배열에 ==로 같은 항목이 있으면 true입니다.',
    example: "${CONTAINS(alert::ips, '192.0.2.2')}",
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
