import { ZslOutputLengthLimitExceededError } from '../exception/index.js'

// 템플릿 누적 출력과 문자열 연결이 같은 경계로 길이를 검사한다.
// 엔진의 최대 문자열 길이를 넘는 결과를 만들기 전에 한도를 검사한다.
export function joinWithinOutputLimit(
  head: string,
  tail: string,
  maxOutputLength: number | undefined,
): string {
  if (
    maxOutputLength !== undefined &&
    head.length + tail.length > maxOutputLength
  ) {
    throw new ZslOutputLengthLimitExceededError(maxOutputLength)
  }
  return head + tail
}
