import * as monaco from 'monaco-editor/editor'
import 'monaco-editor/features/bracketMatching/register'
import 'monaco-editor/features/clipboard/register'
import 'monaco-editor/features/codicon/register'
import 'monaco-editor/features/contextmenu/register'
import 'monaco-editor/features/find/register'
import 'monaco-editor/features/gotoError/register'
import 'monaco-editor/features/hover/register'
import 'monaco-editor/features/lineSelection/register'
import 'monaco-editor/features/linesOperations/register'
import 'monaco-editor/features/multicursor/register'
import 'monaco-editor/features/parameterHints/register'
import 'monaco-editor/features/placeholderText/register'
import 'monaco-editor/features/wordOperations/register'
import 'monaco-editor/features/wordPartOperations/register'
import 'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js'
import 'monaco-editor/editor/contrib/suggest/browser/suggestController.js'
import type { ColorMode } from '@docusaurus/theme-common'
import type { ZslSchema } from '@rnd2/zsl'
import { attachZsl, registerZslLanguage } from '@rnd2/zsl/monaco'
import { type Ref, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { zsl } from './evaluate'
import type { ZslEditorHandle } from './ZslEditor'

self.MonacoEnvironment = {
  getWorker() {
    return new Worker(
      new URL('monaco-editor/editor/editor.worker.js', import.meta.url),
      { type: 'module' },
    )
  },
}

monaco.editor.defineTheme('zsl-light', {
  base: 'vs',
  inherit: true,
  rules: [
    { token: 'text', foreground: '1a1921' },
    { token: 'delimiter.zsl', foreground: '6742b0', fontStyle: 'bold' },
    { token: 'variable', foreground: '1f4f9c' },
    { token: 'property', foreground: '0f6270' },
    { token: 'function', foreground: '855200' },
    { token: 'string', foreground: '9a3412' },
    { token: 'number', foreground: '17613e' },
    { token: 'keyword', foreground: '86198f' },
    { token: 'operator', foreground: '555264' },
    { token: 'delimiter', foreground: '605d6c' },
    { token: 'invalid', foreground: 'a5263f' },
  ],
  colors: {
    'editor.background': '#f9f9fb',
    'editor.foreground': '#1a1921',
    'editorLineNumber.foreground': '#605d6c',
    'editorLineNumber.activeForeground': '#1a1921',
    'editorGutter.background': '#f9f9fb',
    'editorCursor.foreground': '#6742b0',
    'editor.selectionBackground': '#6742b033',
    'editor.inactiveSelectionBackground': '#6742b01f',
    'editor.lineHighlightBackground': '#f0eef480',
    'editor.lineHighlightBorder': '#00000000',
    'editor.placeholder.foreground': '#605d6c',
    'editorBracketMatch.background': '#f1eafb',
    'editorBracketMatch.border': '#6742b066',
    'scrollbarSlider.background': '#605d6c33',
    'scrollbarSlider.hoverBackground': '#605d6c55',
    'scrollbarSlider.activeBackground': '#605d6c77',
  },
})

monaco.editor.defineTheme('zsl-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'text', foreground: 'f3f1f7' },
    { token: 'delimiter.zsl', foreground: 'c5adff', fontStyle: 'bold' },
    { token: 'variable', foreground: '8fc4ff' },
    { token: 'property', foreground: '6fd3dc' },
    { token: 'function', foreground: 'e8c57a' },
    { token: 'string', foreground: 'f2a679' },
    { token: 'number', foreground: '8bd5ad' },
    { token: 'keyword', foreground: 'f09be6' },
    { token: 'operator', foreground: 'ada9ba' },
    { token: 'delimiter', foreground: '9a95a8' },
    { token: 'invalid', foreground: 'ff9caa' },
  ],
  colors: {
    'editor.background': '#121216',
    'editor.foreground': '#f3f1f7',
    'editorLineNumber.foreground': '#ada9ba',
    'editorLineNumber.activeForeground': '#f3f1f7',
    'editorGutter.background': '#121216',
    'editorCursor.foreground': '#c5adff',
    'editor.selectionBackground': '#c5adff40',
    'editor.inactiveSelectionBackground': '#c5adff22',
    'editor.lineHighlightBackground': '#22222a80',
    'editor.lineHighlightBorder': '#00000000',
    'editor.placeholder.foreground': '#ada9ba',
    'editorBracketMatch.background': '#261e36',
    'editorBracketMatch.border': '#c5adff66',
    'scrollbarSlider.background': '#ada9ba33',
    'scrollbarSlider.hoverBackground': '#ada9ba55',
    'scrollbarSlider.activeBackground': '#ada9ba77',
  },
})

registerZslLanguage(monaco, { zsl })

function closeMarkerWidget(editor: monaco.editor.IStandaloneCodeEditor): void {
  const markerController = editor.getContribution(
    'editor.contrib.markerController',
  )
  if (
    markerController &&
    'close' in markerController &&
    typeof markerController.close === 'function'
  ) {
    markerController.close(false)
  }
}

interface ZslMonacoEditorProps {
  ref: Ref<ZslEditorHandle>
  value: string
  schema: ZslSchema | undefined
  onChange: (value: string) => void
  colorMode: ColorMode
}

export default function ZslMonacoEditor({
  ref,
  value,
  schema,
  onChange,
  colorMode,
}: ZslMonacoEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor>(null)
  const attachmentRef = useRef<ReturnType<typeof attachZsl>>(null)
  const isSyncing = useRef(false)
  const theme = colorMode === 'dark' ? 'zsl-dark' : 'zsl-light'
  const latest = useRef({ value, schema, onChange })

  useLayoutEffect(() => {
    latest.current = { value, schema, onChange }
  }, [value, schema, onChange])

  useImperativeHandle(
    ref,
    () => ({
      selectRange(start, end) {
        const editor = editorRef.current
        const model = editor?.getModel()
        if (!editor || !model) return

        const selection = monaco.Selection.fromPositions(
          model.getPositionAt(start),
          model.getPositionAt(end),
        )
        editor.setSelection(selection)
        editor.revealRangeInCenterIfOutsideViewport(selection)
        editor.focus()

        // monaco 의 textarea 입력은 포커스 때 페이지 스크롤을 되돌리므로, 선택한 줄이 고정
        // 내비게이션 아래 보이는 영역 밖에 있으면 페이지를 직접 스크롤한다.
        const line = editor.getScrolledVisiblePosition(
          selection.getStartPosition(),
        )
        const node = editor.getDomNode()
        if (!line || !node) return
        const top = node.getBoundingClientRect().top + line.top
        const visibleTop =
          document.querySelector('.navbar')?.getBoundingClientRect().bottom ?? 0
        if (top < visibleTop || top + line.height > window.innerHeight) {
          window.scrollBy({ top: top - (visibleTop + window.innerHeight) / 2 })
        }
      },
    }),
    [],
  )

  useLayoutEffect(() => {
    if (!host.current) return

    const editor = monaco.editor.create(host.current, {
      value: latest.current.value,
      language: 'zsl',
      'semanticHighlighting.enabled': true,
      tabFocusMode: true,
      automaticLayout: true,
      fixedOverflowWidgets: true,
      ariaLabel: '템플릿',
      // 기본값 'auto' 는 화면 읽기 프로그램을 감지하기 전까지 접근성 트리에 원문을 내지 않는다.
      accessibilitySupport: 'on',
      // EditContext 입력은 접근성 값을 줄 앞뒤 500자로 잘라 보조 입력의 선택 오프셋이 원문과 어긋나고,
      // 포커스 밖에서는 값을 갱신하지 않는다.
      editContext: false,
      // 기본 500줄 단위로 나누면 접근성 값이 가운데를 생략해 보조 입력의 선택 오프셋이 어긋난다.
      // 입력 제한을 넘긴 편집 중에도 원문 전체를 노출하도록 monaco 가 받는 최댓값을 쓴다.
      accessibilityPageSize: 1_073_741_824,
      // 고대비 테마는 아래 테마 효과가 시스템 밝기에 맞춰 고른다.
      autoDetectHighContrast: false,
      placeholder: '템플릿을 입력하세요',
      // 전역 에디터 설정이라 같은 페이지의 다른 monaco 에디터에도 적용된다.
      wordBasedSuggestions: 'off',
      lineNumbers: 'on',
      lineNumbersMinChars: 3,
      lineDecorationsWidth: 12,
      minimap: { enabled: false },
      folding: false,
      overviewRulerLanes: 0,
      wordWrap: 'off',
      autoIndent: 'none',
      useTabStops: false,
      trimAutoWhitespace: false,
      emptySelectionClipboard: false,
      detectIndentation: false,
      tabSize: 2,
      fontFamily: '"Geist Mono Variable", "SFMono-Regular", monospace',
      fontSize: 14,
      lineHeight: 23,
      padding: { top: 14, bottom: 14 },
      scrollBeyondLastLine: false,
      renderLineHighlight: 'line',
      guides: { indentation: false },
      // 기본 10,000자에서 줄 렌더링이 멈추면 입력 제한 안의 긴 줄과 오류 위치가 가려진다.
      stopRenderingLineAfter: -1,
      scrollbar: {
        verticalScrollbarSize: 8,
        horizontalScrollbarSize: 8,
        alwaysConsumeMouseWheel: false,
      },
    })
    editorRef.current = editor
    const model = editor.getModel()
    model?.setEOL(monaco.editor.EndOfLineSequence.LF)
    let handle: ReturnType<typeof attachZsl>
    try {
      handle = attachZsl(monaco, editor, {
        zsl,
        getSchema: () => latest.current.schema,
        checkPaths: true,
      })
    } catch (error) {
      editorRef.current = null
      editor.dispose()
      throw error
    }
    attachmentRef.current = handle
    const changes = editor.onDidChangeModelContent(() => {
      if (!isSyncing.current) latest.current.onChange(editor.getValue())
    })

    void document.fonts.ready.then(() => monaco.editor.remeasureFonts())

    return () => {
      attachmentRef.current = null
      handle.dispose()
      changes.dispose()
      editorRef.current = null
      editor.dispose()
    }
  }, [])

  useLayoutEffect(() => {
    const editor = editorRef.current
    if (!editor) return
    const model = editor.getModel()
    if (!model || model.getValue() === value) return

    isSyncing.current = true
    try {
      closeMarkerWidget(editor)
      model.setValue(value)
      // 한 줄 값을 넣으면 모델 줄바꿈이 OS 기본값(Windows 는 CRLF)으로 돌아간다.
      model.setEOL(monaco.editor.EndOfLineSequence.LF)
    } finally {
      isSyncing.current = false
    }
  }, [value])

  // schema 는 latest 를 갱신하는 effect 가 먼저 반영하므로 refresh() 는 새 스키마를 읽는다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 스키마가 바뀌면 편집 없이 다시 진단한다.
  useLayoutEffect(() => {
    const editor = editorRef.current
    const attachment = attachmentRef.current
    if (!editor || !attachment) return
    closeMarkerWidget(editor)
    attachment.refresh()
  }, [schema])

  useLayoutEffect(() => {
    const forcedColors = window.matchMedia('(forced-colors: active)')
    const darkScheme = window.matchMedia('(prefers-color-scheme: dark)')
    // 에디터는 forced-color-adjust: none 이라 강제 색상 모드에서는 시스템 밝기에 맞는 고대비 테마를 직접 고른다.
    const applyTheme = () => {
      if (!forcedColors.matches) monaco.editor.setTheme(theme)
      else monaco.editor.setTheme(darkScheme.matches ? 'hc-black' : 'hc-light')
    }

    applyTheme()
    forcedColors.addEventListener('change', applyTheme)
    darkScheme.addEventListener('change', applyTheme)
    return () => {
      forcedColors.removeEventListener('change', applyTheme)
      darkScheme.removeEventListener('change', applyTheme)
    }
  }, [theme])

  return <div className="zsl-editor--monaco" ref={host} />
}
