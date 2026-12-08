import type { IDisposable, languages } from 'monaco-editor'
import { ZSL } from '../zsl/zsl.js'
import { monarchLanguage } from './monarch.js'
import { createSemanticTokensProvider } from './semantic-tokens.js'

export interface ZslMonaco {
  readonly languages: Pick<
    typeof languages,
    | 'getLanguages'
    | 'register'
    | 'setMonarchTokensProvider'
    | 'registerDocumentSemanticTokensProvider'
  >
}

export interface RegisterZslLanguageOptions {
  readonly zsl?: ZSL | undefined
}

interface Registration extends IDisposable {
  semantic?: IDisposable
}

const languageId = 'zsl'
const monarchRegistrations = new WeakSet<ZslMonaco['languages']>()
const registrations = new WeakMap<ZslMonaco['languages'], Registration>()

export function registerZslLanguage(
  { languages }: ZslMonaco,
  options?: RegisterZslLanguageOptions,
): IDisposable {
  const previous = registrations.get(languages)
  const registration: Registration = {
    dispose() {
      if (registrations.get(languages) !== registration) return
      registrations.delete(languages)
      registration.semantic?.dispose()
    },
  }
  // Monaco는 제공자를 바꾸는 도중 동기 알림으로 재등록을 호출할 수 있다.
  registrations.set(languages, registration)
  try {
    previous?.semantic?.dispose()
    registerMonarchOnce(languages)
    if (registrations.get(languages) === registration) {
      const zsl = options?.zsl ?? new ZSL()
      const semantic = languages.registerDocumentSemanticTokensProvider(
        languageId,
        createSemanticTokensProvider(zsl),
      )
      if (registrations.get(languages) === registration) {
        registration.semantic = semantic
      } else {
        semantic.dispose()
      }
    }
    return registration
  } catch (error) {
    registration.dispose()
    throw error
  }
}

function registerMonarchOnce(languages: ZslMonaco['languages']): void {
  if (monarchRegistrations.has(languages)) return
  monarchRegistrations.add(languages)
  try {
    if (!languages.getLanguages().some(({ id }) => id === languageId)) {
      languages.register({ id: languageId })
    }
    languages.setMonarchTokensProvider(languageId, monarchLanguage)
  } catch (error) {
    monarchRegistrations.delete(languages)
    throw error
  }
}
