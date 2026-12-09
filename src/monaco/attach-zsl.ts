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
}

const markerOwner = 'zsl'
const errorSeverity = 8
const markerWritersByStore = new WeakMap<object, Map<string, symbol>>()
const connections = new WeakMap<ZslMarkerEditor, IDisposable>()

export function attachZsl<Model extends ZslMarkerModel>(
  { editor: markerStore }: ZslMarkerMonaco<Model>,
  editor: ZslMarkerEditor<Model>,
  options?: AttachZslOptions,
): IDisposable {
  connections.get(editor)?.dispose()
  const markerWriters =
    markerWritersByStore.get(markerStore) ?? new Map<string, symbol>()
  markerWritersByStore.set(markerStore, markerWriters)
  const zsl = options?.zsl ?? new ZSL()
  const getSchema = options?.getSchema
  const writer = Symbol()
  const subscriptions: IDisposable[] = []
  let model: Model | null = null

  const connection: IDisposable = {
    dispose() {
      if (connections.get(editor) !== connection) return
      connections.delete(editor)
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
    const current = editor.getModel()
    if (model !== current) {
      const previous = model
      model = null
      if (previous) {
        releaseModelSchema(previous, connection)
        clearMarkers(previous)
        if (
          connections.get(editor) !== connection ||
          editor.getModel() !== current
        ) {
          return
        }
      }
      if (connections.get(editor) !== connection) {
        // 에디터의 getModel() 호출 중에도 연결이 해제될 수 있다.
        return
      }
      if (current) claimModelSchema(current, connection, getSchema)
    }
    model = current
    if (!current) return

    const length = current.getValueLength()
    const { maxInputLength } = zsl
    let diagnostics: readonly ZslDiagnostic[]
    if (maxInputLength !== undefined && length > maxInputLength) {
      const { code, message } = new ZslInputLengthLimitExceededError(
        maxInputLength,
      )
      diagnostics = [
        { code, message, span: { start: maxInputLength, end: length } },
      ]
    } else {
      try {
        diagnostics = zsl.diagnose(current.getValue())
      } catch (error) {
        clearMarkers(current)
        throw error
      }
    }

    const markers = diagnostics.map((diagnostic) =>
      toMarker(current, diagnostic),
    )
    if (model !== current) return
    const uri = current.uri.toString()
    markerStore.setModelMarkers(current, markerOwner, markers)
    if (markers.length === 0) markerWriters.delete(uri)
    else markerWriters.set(uri, writer)
  }

  connections.set(editor, connection)
  try {
    subscriptions.push(editor.onDidChangeModelContent(updateMarkers))
    subscriptions.push(editor.onDidChangeModel(updateMarkers))
    subscriptions.push(editor.onDidDispose(connection.dispose))
    updateMarkers()
    return connection
  } catch (error) {
    connection.dispose()
    throw error
  }
}

function toMarker(
  model: ZslMarkerModel,
  { code, message, span }: ZslDiagnostic,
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
    severity: errorSeverity,
    code,
    message,
    startLineNumber,
    startColumn,
    endLineNumber,
    endColumn,
  }
}
