import type { languages } from 'monaco-editor'
import type { ZSL } from '../zsl/zsl.js'

export function createSignatureHelpProvider(
  zsl: ZSL,
): languages.SignatureHelpProvider {
  return {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [')'],
    provideSignatureHelp(model, position) {
      const { maxInputLength } = zsl
      if (
        maxInputLength !== undefined &&
        model.getValueLength() > maxInputLength
      ) {
        return null
      }
      const help = zsl.signatureHelp(
        model.getValue(),
        model.getOffsetAt(position),
      )
      if (help === undefined) {
        return null
      }
      const { signature, activeParameter } = help
      const parameters: languages.ParameterInformation[] = []
      let label = `${signature.name}(`
      for (const [
        index,
        { name, description },
      ] of signature.parameters.entries()) {
        if (index > 0) label += ', '
        parameters.push({
          label: [label.length, label.length + name.length],
          documentation: description,
        })
        label += name
      }
      label += ')'
      return {
        value: {
          signatures: [
            { label, documentation: signature.description, parameters },
          ],
          activeSignature: 0,
          activeParameter,
        },
        dispose() {},
      }
    },
  }
}
