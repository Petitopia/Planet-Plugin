import type { Planet } from '#interface'
import { sourceManager } from '../lib/sources/manager.js'
import { readJson, writeJson } from '../lib/storage.js'

export interface SelfStaminaRecord {
  qq: string
  stamina: number
  maxStamina: number
  updatedAt: string
}

/**
 * F19 格连商店抽卡记录分析（预留服务层，默认通过 miyoushe/mock 源返回预留结构）
 */
export async function getReservedGachaSummary(uid: string): Promise<Planet.SourceResult<Planet.ReservedGachaSummary>> {
  return sourceManager.queryFirst('gacha', (adapter, ctx) => adapter.getGachaSummary?.(uid, ctx))
}

/**
 * F20 账号信息查询（预留服务层，默认通过 miyoushe/mock 源返回预留结构）
 */
export async function getReservedAccountNote(uid: string): Promise<Planet.SourceResult<Planet.ReservedAccountNote>> {
  return sourceManager.queryFirst('account', (adapter, ctx) => adapter.getAccountNote?.(uid, ctx))
}

/**
 * F20 免费替代方案：玩家手动记录「自报体力」并估算回满时间
 */
export function recordSelfStamina(qq: string, stamina: number, maxStamina = 160): SelfStaminaRecord {
  const all = readJson<Record<string, SelfStaminaRecord>>('stamina.json', {})
  const safeVal = Math.max(0, Math.min(maxStamina, Math.round(stamina)))
  const record: SelfStaminaRecord = {
    qq,
    stamina: safeVal,
    maxStamina,
    updatedAt: new Date().toISOString(),
  }
  all[qq] = record
  writeJson('stamina.json', all)
  return record
}

export function getSelfStamina(qq: string): SelfStaminaRecord | null {
  const all = readJson<Record<string, SelfStaminaRecord>>('stamina.json', {})
  return all[qq] || null
}
