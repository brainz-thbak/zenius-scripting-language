import type { editor, IDisposable, IPosition, IRange } from 'monaco-editor'
import {
  type ZslDiagnostic,
  ZslInputLengthLimitExceededError,
} from '../exception/index.js'
import { ZSL } from '../zsl/zsl.js'
import { disposeAll } from './dispose-all.js'
import {
  claimModelSchema,
  type GetZslSchema,
  releaseModelSchema,
} from './model-schemas.js'

export interface ZslMarkerModel
  extends Pick<editor.ITextModel, 'getValue' | 'getValueLength'> {
  readonly uri: Pick<editor.ITextModel['uri'], 'toString'>
  getPositionAt(offset: number): IPosition
  validateRange(range: IRange): IRange
}

export interface ZslMarkerEditor<
  Model extends ZslMarkerModel = ZslMarkerModel,
> {
  getModel(): Model | null
  onDidChangeModelContent(listener: () => void): IDisposable
  onDidChangeModel(listener: () => void): IDisposable
  onDidDispose(listener: () => void): IDisposable
}

export interface ZslMarkerMonaco<
  Model extends ZslMarkerModel = ZslMarkerModel,
> {
  readonly editor: {
    setModelMarkers: (
      model: Model,
      owner: string,
      markers: editor.IMarkerData[],
    ) => void
  }
}

export interface AttachZslOptions {
  readonly zsl?: ZSL | undefined
  readonly getSchema?: GetZslSchema | undefined
  // getSchema 가 돌려주는 목록을 키 전부로 보고, 없는 경로를 Warning 마커로 표시한다.
  readonly checkPaths?: boolean | undefined
}

const markerOwner = 'zsl'
const errorSeverity = 8
const warningSeverity = 4
const markerWritersByStore = new WeakMap<object, Map<string, symbol>>()
const connections = new WeakMap<ZslMarkerEditor, IDisposable>()

export function attachZsl<Model extends ZslMarkerModel>(
  { editor: markerStore }: ZslMarkerMonaco<Model>,
  editor: ZslMarkerEditor<Model>,
  options?: AttachZslOptions,
): IDisposable & { refresh(): void } {
  connections.get(editor)?.dispose()
  const markerWriters =
    markerWritersByStore.get(markerStore) ?? new Map<string, symbol>()
  markerWritersByStore.set(markerStore, markerWriters)
  const zsl = options?.zsl ?? new ZSL()
  const getSchema = options?.getSchema
  const checkPaths = options?.checkPaths
  const writer = Symbol()
  const subscriptions: IDisposable[] = []
  let model: Model | null = null
  let attached = false
  let revision = 0

  const connection = {
    refresh: updateMarkers,
    dispose() {
      if (connections.get(editor) !== connection) return
      connections.delete(editor)
      revision++
      const previous = model
      model = null
      if (previous) releaseModelSchema(previous, connection)
      disposeAll([
        ...subscriptions.splice(0),
        ...(previous ? [{ dispose: () => clearMarkers(previous) }] : []),
      ])
    },
  }

  function clearMarkers(target: Model): void {
    const uri = target.uri.toString()
    if (markerWriters.get(uri) !== writer) return
    markerWriters.delete(uri)
    markerStore.setModelMarkers(target, markerOwner, [])
  }

  function updateMarkers(): void {
    if (connections.get(editor) !== connection) return
    const update = ++revision
    const current = editor.getModel()
    if (update !== revision) return
    if (model !== current) {
      const previous = model
      model = null
      if (previous) {
        releaseModelSchema(previous, connection)
        clearMarkers(previous)
        if (update !== revision) return
        // editor.getModel() 호출 중에도 연결이 해제될 수 있어 호출한 뒤에 번호를 본다.
        if (editor.getModel() !== current || update !== revision) return
      }
      if (current) claimModelSchema(current, connection, getSchema)
    }
    model = current
    if (!current) return

    const length = current.getValueLength()
    const { maxInputLength } = zsl
    let diagnostics: readonly ZslDiagnostic[]
    let warnings: readonly ZslDiagnostic[] = []
    let pathFailure: { error: unknown } | undefined
    if (maxInputLength !== undefined && length > maxInputLength) {
      const { code, message } = new ZslInputLengthLimitExceededError(
        maxInputLength,
      )
      diagnostics = [
        { code, message, span: { start: maxInputLength, end: length } },
      ]
    } else {
      let source: string
      try {
        source = current.getValue()
        diagnostics = zsl.diagnose(source)
      } catch (error) {
        if (update === revision) clearMarkers(current)
        throw error
      }
      if (update !== revision) return
      if (checkPaths) {
        try {
          const schema = getSchema?.()
          if (update !== revision) return
          warnings = zsl.checkPaths(source, schema)
        } catch (error) {
          // 연결 직후에는 마커를 쓰지 않고 던진다. 연결 뒤에는 오류 마커를 남긴다.
          if (!attached) throw error
          pathFailure = { error }
        }
      }
    }

    try {
      if (update === revision) {
        const markers = [
          ...diagnostics.map((diagnostic) =>
            toMarker(current, diagnostic, errorSeverity),
          ),
          ...warnings.map((warning) =>
            toMarker(current, warning, warningSeverity),
          ),
        ]
        if (update === revision) {
          const uri = current.uri.toString()
          markerStore.setModelMarkers(current, markerOwner, markers)
          if (markers.length === 0) markerWriters.delete(uri)
          else markerWriters.set(uri, writer)
        }
      }
    } catch (error) {
      throw pathFailure ? pathFailure.error : error
    }
    if (pathFailure) throw pathFailure.error
  }

  connections.set(editor, connection)
  try {
    subscriptions.push(editor.onDidChangeModelContent(updateMarkers))
    subscriptions.push(editor.onDidChangeModel(updateMarkers))
    subscriptions.push(editor.onDidDispose(connection.dispose))
    updateMarkers()
    attached = true
    return connection
  } catch (error) {
    connection.dispose()
    throw error
  }
}

function toMarker(
  model: ZslMarkerModel,
  { code, message, span }: ZslDiagnostic,
  severity: number,
): editor.IMarkerData {
  const start = model.getPositionAt(span.start)
  const end = model.getPositionAt(span.end)
  const { startLineNumber, startColumn, endLineNumber, endColumn } =
    model.validateRange({
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column,
    })
  return {
    severity,
    code,
    message,
    startLineNumber,
    startColumn,
    endLineNumber,
    endColumn,
  }
}
