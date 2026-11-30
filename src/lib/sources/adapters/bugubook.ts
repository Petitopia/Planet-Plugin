import type { Planet } from '#interface'
import type { SourceAdapter, SourceQueryContext } from '../types.js'
import { LocalAdapter } from './local.js'

const localFallback = new LocalAdapter()

/**
 * 杏鲍菇手册适配器（bugubook.cn）
 * 需求文档约定菜谱不运行时热抓第三方站点，以随插件分发的校对快照为主；
 * 该适配器作为高优先级菜谱源节点，支持后续直接接入实时 API。
 */
export class BugubookAdapter implements SourceAdapter {
  readonly id = 'bugubook'
  readonly writable = false

  async getRecipes(_ctx: SourceQueryContext): Promise<Planet.Recipe[] | null> {
    const all = await localFallback.getRecipes()
    const matched = all.filter(r => r.source.includes('杏鲍菇手册') || r.source.includes('bugubook'))
    return matched.length ? matched : all
  }

  async getVegPrices(_ctx: SourceQueryContext): Promise<Planet.VegPriceRound | null> {
    return null
  }
}
