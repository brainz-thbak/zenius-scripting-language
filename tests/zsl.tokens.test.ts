import { describe, expect, it } from 'vitest'
import {
  ZSL,
  type ZslToken,
  type ZslTokenError,
  type ZslTokenErrorCode,
} from '../src/zsl/index.js'

const zsl = new ZSL()

type TokenFields<T extends ZslToken = ZslToken> = T extends ZslToken
  ? Omit<T, 'span'>
  : never

function token(start: number, end: number, fields: TokenFields): ZslToken {
  return { ...fields, span: { start, end } }
}

function tokenError(
  code: ZslTokenErrorCode,
  start: number,
  end: number,
): ZslTokenError {
  return { code, span: { start, end } }
}

describe('ZSL.tokenize', () => {
  // 쓰다 만 입력과 오류가 있는 입력도 예외 없이 원문 끝까지 나눈다.
  // 오류가 난 토큰은 원래 종류를 유지하고, 토큰 범위와 오류 범위는 다를 수 있다.
  it.each([
    {
      source: '${event::',
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: false }),
        token(2, 7, { kind: 'identifier' }),
        token(7, 9, { kind: 'pathSeparator' }),
      ],
    },
    {
      source: '${FOR',
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: false }),
        token(2, 5, { kind: 'identifier' }),
      ],
    },
    {
      source: '${a\n+\n1}',
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 3, { kind: 'identifier' }),
        token(4, 5, { kind: 'operator' }),
        token(6, 7, { kind: 'number' }),
        token(7, 8, { kind: 'templateClose' }),
      ],
    },
    {
      source: 'a \\${b} c',
      tokens: [token(0, 9, { kind: 'text' })],
    },
    {
      source: '\\\\${a}',
      tokens: [
        token(0, 2, { kind: 'text' }),
        token(2, 4, { kind: 'templateOpen', terminated: true }),
        token(4, 5, { kind: 'identifier' }),
        token(5, 6, { kind: 'templateClose' }),
      ],
    },
    {
      source: "${'}'}",
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 5, { kind: 'string', terminated: true }),
        token(5, 6, { kind: 'templateClose' }),
      ],
    },
    {
      source: '${1 @ 2}',
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 3, { kind: 'number' }),
        token(4, 5, {
          kind: 'error',
          error: tokenError('UNEXPECTED_CHARACTER', 4, 5),
        }),
        token(6, 7, { kind: 'number' }),
        token(7, 8, { kind: 'templateClose' }),
      ],
    },
    {
      source: "${'a\\qb' + 1}",
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 8, {
          kind: 'string',
          terminated: true,
          error: tokenError('UNSUPPORTED_ESCAPE', 4, 6),
        }),
        token(9, 10, { kind: 'operator' }),
        token(11, 12, { kind: 'number' }),
        token(12, 13, { kind: 'templateClose' }),
      ],
    },
    {
      source: "${'x\\q'\u0301 + 1}",
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 8, {
          kind: 'string',
          terminated: true,
          error: tokenError('UNSUPPORTED_ESCAPE', 4, 6),
        }),
        token(9, 10, { kind: 'operator' }),
        token(11, 12, { kind: 'number' }),
        token(12, 13, { kind: 'templateClose' }),
      ],
    },
    {
      source: "${'a\\qb",
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: false }),
        token(2, 7, {
          kind: 'string',
          terminated: false,
          error: tokenError('UNSUPPORTED_ESCAPE', 4, 6),
        }),
      ],
    },
    {
      source: "${'a\nb' + 1}",
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 7, {
          kind: 'string',
          terminated: true,
          error: tokenError('INVALID_STRING_CHARACTER', 4, 5),
        }),
        token(8, 9, { kind: 'operator' }),
        token(10, 11, { kind: 'number' }),
        token(11, 12, { kind: 'templateClose' }),
      ],
    },
    {
      source: '${1. + 2}',
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 4, {
          kind: 'number',
          error: tokenError('MISSING_FRACTION_DIGIT', 3, 4),
        }),
        token(5, 6, { kind: 'operator' }),
        token(7, 8, { kind: 'number' }),
        token(8, 9, { kind: 'templateClose' }),
      ],
    },
    {
      source: '${14.́}',
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 6, {
          kind: 'number',
          error: tokenError('UNEXPECTED_CHARACTER', 4, 6),
        }),
        token(6, 7, { kind: 'templateClose' }),
      ],
    },
    {
      source: "${؀'a}b' + 1}",
      tokens: [
        token(0, 2, { kind: 'templateOpen', terminated: true }),
        token(2, 3, {
          kind: 'error',
          error: tokenError('UNEXPECTED_CHARACTER', 2, 4),
        }),
        token(3, 8, { kind: 'string', terminated: true }),
        token(9, 10, { kind: 'operator' }),
        token(11, 12, { kind: 'number' }),
        token(12, 13, { kind: 'templateClose' }),
      ],
    },
  ])('tokenizes $source', ({ source, tokens }) => {
    expect(zsl.tokenize(source)).toStrictEqual(tokens)
  })
})
