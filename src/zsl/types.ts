import type { SourceSpan } from '../ast/index.js'
import type { TokenErrorCode } from '../lexer/index.js'
import type { ZSL } from './zsl.js'

export interface ZslOptions {
  readonly maxInputLength?: number | undefined
  readonly maxOutputLength?: number | undefined
  readonly timeZone?: string | undefined
}

export type ZslConstructor = new (options?: ZslOptions) => ZSL

export type ZslTokenKind =
  | 'text'
  | 'templateOpen'
  | 'templateClose'
  | 'identifier'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'operator'
  | 'question'
  | 'colon'
  | 'pathSeparator'
  | 'leftParen'
  | 'rightParen'
  | 'comma'
  | 'error'

export type ZslTokenErrorCode = TokenErrorCode

export interface ZslTokenError {
  readonly code: ZslTokenErrorCode
  readonly span: SourceSpan
}

type TokenFieldsByKind = {
  text: { readonly error?: never }
  templateOpen: { readonly terminated: boolean; readonly error?: never }
  templateClose: { readonly error?: never }
  string:
    | { readonly terminated: true; readonly error?: ZslTokenError }
    | { readonly terminated: false; readonly error: ZslTokenError }
  error: { readonly error: ZslTokenError }
}

export type ZslToken = {
  [Kind in ZslTokenKind]: {
    readonly kind: Kind
    readonly span: SourceSpan
  } & (Kind extends keyof TokenFieldsByKind
    ? TokenFieldsByKind[Kind]
    : { readonly error?: ZslTokenError })
}[ZslTokenKind]

export type ZslSchema = readonly ZslSchemaField[]

export interface ZslSchemaField {
  readonly name: string
  readonly fields?: ZslSchema | undefined
}

export interface ZslCompleteOptions {
  readonly schema?: ZslSchema | undefined
}

export type ZslCompletionItem =
  | {
      readonly kind: 'pathKey'
      readonly text: string
      readonly key: string
    }
  | {
      readonly kind: 'function'
      readonly text: string
    }

export interface ZslCompletion {
  readonly span: SourceSpan
  readonly items: readonly ZslCompletionItem[]
}

export interface ZslFunctionParameter {
  readonly name: string
  readonly description: string
}

export interface ZslFunctionSignature {
  readonly name: string
  readonly description: string
  readonly parameters: readonly ZslFunctionParameter[]
}

export interface ZslSignatureHelp {
  readonly signature: ZslFunctionSignature
  readonly activeParameter: number
}
