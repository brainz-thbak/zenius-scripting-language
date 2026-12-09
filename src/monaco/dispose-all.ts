import type { IDisposable } from 'monaco-editor'

export function disposeAll(disposables: readonly IDisposable[]): void {
  let failure: { error: unknown } | undefined
  for (const disposable of disposables) {
    try {
      disposable.dispose()
    } catch (error) {
      failure ??= { error }
    }
  }
  if (failure !== undefined) throw failure.error
}
