import type { LiteralValue } from '../ast/index.js'

// 템플릿 출력과 문자열 연결이 값을 문자열로 바꾸는 규칙이다.
export function renderValue(value: LiteralValue): string {
  const text = String(value)
  if (typeof value !== 'number') {
    return text
  }
  const exponentOffset = text.indexOf('e-')
  if (exponentOffset === -1) {
    return text
  }
  const sign = text.startsWith('-') ? '-' : ''
  const exponent = Number(text.slice(exponentOffset + 2))
  const digits = text.slice(sign.length, exponentOffset).replace('.', '')
  return `${sign}0.${'0'.repeat(exponent - 1)}${digits}`
}
