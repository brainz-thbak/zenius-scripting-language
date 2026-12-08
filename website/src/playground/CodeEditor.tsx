import { useRef } from 'react'

interface CodeEditorProps {
  value: string
  onChange: (value: string) => void
}

export function CodeEditor({ value, onChange }: CodeEditorProps) {
  const gutter = useRef<HTMLDivElement>(null)
  const lineCount = value.split('\n').length

  return (
    <section className="zsl-panel" aria-labelledby="zsl-context-label">
      <div className="zsl-panel-heading">
        <label id="zsl-context-label" htmlFor="zsl-context">
          컨텍스트
        </label>
        <span className="zsl-language-tag">JSON</span>
      </div>
      <div className="zsl-editor">
        <div className="zsl-editor-gutter" ref={gutter} aria-hidden="true">
          {Array.from({ length: lineCount }, (_, index) => index + 1).map(
            (line) => (
              <div key={line}>{line}</div>
            ),
          )}
        </div>
        <textarea
          id="zsl-context"
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          onScroll={(event) => {
            if (gutter.current)
              gutter.current.scrollTop = event.currentTarget.scrollTop
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          placeholder="{}"
        />
      </div>
    </section>
  )
}
