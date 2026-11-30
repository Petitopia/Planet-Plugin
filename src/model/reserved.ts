import type { Planet } from '#interface'
import { sourceManager } from '../lib/sources/manager.js'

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
