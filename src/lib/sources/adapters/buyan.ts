import type { Planet } from '#interface'
import type { SourceAdapter, SourceQueryContext } from '../types.js'
import { LocalAdapter } from './local.js'

const localFallback = new LocalAdapter()

/**
 * Buyan Petit Planet Cookbook 适配器（blog.buyan.me）
 * 用于补集与英文菜名对照校验
 */
export class BuyanAdapter implements SourceAdapter {
  readonly id = 'buyan'
  readonly writable = false

  async getRecipes(_ctx: SourceQueryContext): Promise<Planet.Recipe[] | null> {
    const all = await localFallback.getRecipes()
    const matched = all.filter(
      r => Boolean(r.enName) || r.source.toLowerCase().includes('buyan')
    )
    return matched.length ? matched : null
  }
}
