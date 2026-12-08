import type { languages } from 'monaco-editor'

export const monarchLanguage: languages.IMonarchLanguage = {
  tokenPostfix: '',
  defaultToken: '',
  tokenizer: {
    root: [
      // 역슬래시 쌍을 모두 소비한 뒤 남은 하나만 `${`를 이스케이프한다.
      [/(?=\\)(?:\\\\)*(?:\\(?:\$\{)?)?/, 'text'],
      [/\$\{/, { token: 'delimiter.zsl', next: '@expression' }],
      [/[^\\$]+/, 'text'],
      [/\$/, 'text'],
    ],
    expression: [
      [/\}/, { token: 'delimiter.zsl', next: '@pop' }],
      [/'/, { token: '', next: '@singleQuotedString' }],
      [/"/, { token: '', next: '@doubleQuotedString' }],
      [/[^}'"]+/, ''],
    ],
    singleQuotedString: [
      [/\\./, ''],
      [/'/, { token: '', next: '@pop' }],
      [/[^'\\]+/, ''],
      [/\\/, ''],
    ],
    doubleQuotedString: [
      [/\\./, ''],
      [/"/, { token: '', next: '@pop' }],
      [/[^"\\]+/, ''],
      [/\\/, ''],
    ],
  },
}
