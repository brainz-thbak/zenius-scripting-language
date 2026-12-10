import type { IDisposable, languages } from 'monaco-editor'
import { ZSL } from '../zsl/zsl.js'
import { createCompletionProvider } from './completion.js'
import { disposeAll } from './dispose-all.js'
import { monarchLanguage } from './monarch.js'
import { createSemanticTokensProvider } from './semantic-tokens.js'
import { createSignatureHelpProvider } from './signature-help.js'

export interface ZslMonaco {
  readonly languages: Pick<
    typeof languages,
    | 'getLanguages'
    | 'register'
    | 'setMonarchTokensProvider'
    | 'registerDocumentSemanticTokensProvider'
    | 'registerCompletionItemProvider'
    | 'registerSignatureHelpProvider'
  >
}

export interface RegisterZslLanguageOptions {
  readonly zsl?: ZSL | undefined
}

interface Registration extends IDisposable {
  readonly providers: IDisposable[]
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
    providers: [],
    dispose() {
      if (registrations.get(languages) !== registration) return
      registrations.delete(languages)
      disposeAll(registration.providers.splice(0))
    },
  }

  // Monaco는 제공자를 바꾸는 도중 동기 알림으로 재등록을 호출할 수 있다.
  registrations.set(languages, registration)
  try {
    if (previous) disposeAll(previous.providers.splice(0))
    registerMonarchOnce(languages)
    if (registrations.get(languages) !== registration) return registration
    const zsl = options?.zsl ?? new ZSL()
    const registerProviders = [
      () =>
        languages.registerDocumentSemanticTokensProvider(
          languageId,
          createSemanticTokensProvider(zsl),
        ),
      () =>
        languages.registerCompletionItemProvider(
          languageId,
          createCompletionProvider(zsl),
        ),
      () =>
        languages.registerSignatureHelpProvider(
          languageId,
          createSignatureHelpProvider(zsl),
        ),
    ]
    for (const registerProvider of registerProviders) {
      const provider = registerProvider()
      if (registrations.get(languages) !== registration) {
        provider.dispose()
        break
      }
      registration.providers.push(provider)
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
