import type { ZslSchema } from '../zsl/types.js'

export type GetZslSchema = () => ZslSchema | undefined

interface ModelSchema {
  readonly owner: object
  readonly getSchema: GetZslSchema | undefined
}

// 완성 제공자는 에디터가 아닌 모델을 받으므로 스키마를 모델 객체에 묶는다.
// 한 모델에는 마지막으로 그 모델을 맡은 연결의 항목 하나만 있다.
const schemasByModel = new WeakMap<object, ModelSchema>()

export function claimModelSchema(
  model: object,
  owner: object,
  getSchema: GetZslSchema | undefined,
): void {
  schemasByModel.set(model, { owner, getSchema })
}

export function releaseModelSchema(model: object, owner: object): void {
  if (schemasByModel.get(model)?.owner === owner) schemasByModel.delete(model)
}

export function readModelSchema(model: object): ZslSchema | undefined {
  return schemasByModel.get(model)?.getSchema?.()
}
