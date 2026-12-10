import BrowserOnly from '@docusaurus/BrowserOnly'
import type { ZslSchema } from '@rnd2/zsl'
import { useColorMode } from '@docusaurus/theme-common'
import {
  Component,
  forwardRef,
  lazy,
  type ReactNode,
  Suspense,
  useImperativeHandle,
  useRef,
} from 'react'

export interface ZslEditorHandle {
  selectRange(start: number, end: number): void
}

interface ZslEditorProps {
  value: string
  schema: ZslSchema | undefined
  onChange: (value: string) => void
}

const ZslMonacoEditor = lazy(() => import('./ZslMonacoEditor'))

function ReadOnlyTemplate({ value, busy }: { value: string; busy: boolean }) {
  const lineCount = value.split('\n').length

  return (
    <div className="zsl-editor-fallback">
      <div className="zsl-editor-gutter" aria-hidden="true">
        {Array.from({ length: lineCount }, (_, index) => index + 1).map(
          (line) => (
            <div key={line}>{line}</div>
          ),
        )}
      </div>
      <pre aria-busy={busy}>{value}</pre>
    </div>
  )
}

class EditorErrorBoundary extends Component<
  { value: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <>
          <ReadOnlyTemplate value={this.props.value} busy={false} />
          <p className="zsl-editor-load-error" role="status">
            에디터를 불러오지 못했습니다
          </p>
        </>
      )
    }
    return this.props.children
  }
}

export const ZslEditor = forwardRef<ZslEditorHandle, ZslEditorProps>(
  function ZslEditor({ value, schema, onChange }, ref) {
    const { colorMode } = useColorMode()
    const editorRef = useRef<ZslEditorHandle>(null)
    const fallback = <ReadOnlyTemplate value={value} busy />

    useImperativeHandle(
      ref,
      () => ({
        selectRange(start, end) {
          editorRef.current?.selectRange(start, end)
        },
      }),
      [],
    )

    return (
      <section className="zsl-panel" aria-labelledby="zsl-template-label">
        <div className="zsl-panel-heading">
          <h2 id="zsl-template-label">템플릿</h2>
          <span className="zsl-language-tag">ZSL</span>
        </div>
        <BrowserOnly fallback={fallback}>
          {() => (
            <EditorErrorBoundary value={value}>
              <Suspense fallback={fallback}>
                <ZslMonacoEditor
                  ref={editorRef}
                  value={value}
                  schema={schema}
                  onChange={onChange}
                  colorMode={colorMode}
                />
              </Suspense>
            </EditorErrorBoundary>
          )}
        </BrowserOnly>
      </section>
    )
  },
)
