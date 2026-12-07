import type { Planet } from '#interface'
import type { SourceAdapter, SourceQueryContext } from './types.js'
import { clampPriority } from '../common.js'
import settings from '../settings.js'
import { XbgdAdapter } from './adapters/xbgd.js'
import { BugubookAdapter } from './adapters/bugubook.js'
import { LocalAdapter } from './adapters/local.js'
import { BuyanAdapter } from './adapters/buyan.js'
import { miyousheAdapter } from './adapters/miyoushe.js'
import { MockAdapter } from './adapters/mock.js'
import { HolyfoxAdapter } from './adapters/holyfox.js'

export class DataSourceManager {
  private adapters = new Map<string, SourceAdapter>()

  constructor() {
    this.registerAdapter(new XbgdAdapter())
    this.registerAdapter(new BugubookAdapter())
    this.registerAdapter(new LocalAdapter())
    this.registerAdapter(new BuyanAdapter())
    this.registerAdapter(new HolyfoxAdapter())
    this.registerAdapter(miyousheAdapter)
    this.registerAdapter(new MockAdapter())
  }

  /** 注册或替换适配器（便于测试或扩展新数据源） */
  registerAdapter(adapter: SourceAdapter): void {
    this.adapters.set(adapter.id, adapter)
  }

  getAdapter(id: string): SourceAdapter | undefined {
    return this.adapters.get(id)
  }

  /**
   * 获取全部数据源配置并按 priority (0-100) 降序排列
   */
  listSources(domain?: Planet.SourceDomain): Planet.SourceConfig[] {
    const raw = settings.getConfig('sources')?.items || {}
    const list: Planet.SourceConfig[] = Object.entries(raw).map(([key, cfg]) => ({
      ...cfg,
      id: cfg.id || key,
      priority: clampPriority(cfg.priority ?? 50),
      enabled: cfg.enabled !== false,
      domains: Array.isArray(cfg.domains) ? cfg.domains : [],
    }))

    return list
      .filter(s => !domain || s.domains.includes(domain))
      .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
  }

  /**
   * 调整指定源优先级（0-100）并持久化到 config/sources.yaml
   */
  setSourcePriority(sourceId: string, priority: number): { ok: boolean; priority: number; message: string } {
    const cfg = settings.getConfig('sources')
    const items = { ...(cfg?.items || {}) }
    if (!items[sourceId]) {
      return { ok: false, priority: 0, message: `未找到数据源「${sourceId}」` }
    }
    const clamped = clampPriority(priority)
    items[sourceId] = { ...items[sourceId], priority: clamped }
    settings.setSingleConfig('sources', 'items', items)
    return {
      ok: true,
      priority: clamped,
      message: `已将数据源「${items[sourceId].name || sourceId}」优先级调整为 ${clamped}（0-100，数值越大越优先）`,
    }
  }

  /**
   * 启用或禁用指定数据源
   */
  setSourceEnabled(sourceId: string, enabled: boolean): { ok: boolean; message: string } {
    const cfg = settings.getConfig('sources')
    const items = { ...(cfg?.items || {}) }
    if (!items[sourceId]) {
      return { ok: false, message: `未找到数据源「${sourceId}」` }
    }
    items[sourceId] = { ...items[sourceId], enabled }
    settings.setSingleConfig('sources', 'items', items)
    return {
      ok: true,
      message: `已${enabled ? '启用' : '禁用'}数据源「${items[sourceId].name || sourceId}」`,
    }
  }

  /**
   * 按优先级从高到低依次查询，命中首个非空有效结果即返回；
   * 失败时自动降级到下一优先级源。
   */
  async queryFirst<T>(
    domain: Planet.SourceDomain,
    fn: (adapter: SourceAdapter, ctx: SourceQueryContext) => Promise<T | null | undefined> | undefined,
    isValid: (val: T) => boolean = val => (Array.isArray(val) ? val.length > 0 : val != null)
  ): Promise<Planet.SourceResult<T>> {
    const candidates = this.listSources(domain).filter(s => s.enabled)
    const errors: string[] = []

    for (const cfg of candidates) {
      const adapter = this.adapters.get(cfg.id)
      if (!adapter) continue
      try {
        const data = await fn(adapter, { config: cfg })
        if (data !== null && data !== undefined && isValid(data)) {
          return {
            ok: true,
            data,
            meta: {
              sourceId: cfg.id,
              sourceName: cfg.name,
              priority: cfg.priority,
              isMock: Boolean(cfg.isMock),
              fromCache: false,
              reserved: Boolean(cfg.reserved),
              fetchedAt: new Date().toISOString(),
            },
          }
        }
      } catch (err: any) {
        errors.push(`${cfg.name}: ${err?.message || '查询失败'}`)
      }
    }

    return {
      ok: false,
      meta: {
        sourceId: 'none',
        sourceName: '无可用数据源',
        priority: 0,
        isMock: false,
        fromCache: false,
        fetchedAt: new Date().toISOString(),
      },
      error: errors.join('；') || `领域 ${domain} 暂无可用数据`,
    }
  }

  /**
   * 并行请求所有启用的数据源并按优先级取并集（高优先级条目优先保留，可选合并补充字段）
   */
  async queryMerged<T>(
    domain: Planet.SourceDomain,
    fn: (adapter: SourceAdapter, ctx: SourceQueryContext) => Promise<T[] | null | undefined> | undefined,
    keyFn: (item: T) => string,
    mergeFn?: (existing: T, incoming: T) => T
  ): Promise<Planet.SourceResult<T[]>> {
    const candidates = this.listSources(domain)
      .filter(s => s.enabled)
      .map(cfg => ({ cfg, adapter: this.adapters.get(cfg.id) }))
      .filter((entry): entry is { cfg: Planet.SourceConfig; adapter: SourceAdapter } => Boolean(entry.adapter))

    const seen = new Map<string, T>()
    const usedSources: string[] = []
    let primaryMeta: Planet.SourceMeta | null = null
    const errors: string[] = []

    const settled = await Promise.allSettled(
      candidates.map(({ cfg, adapter }) => Promise.resolve(fn(adapter, { config: cfg })))
    )

    for (let i = 0; i < candidates.length; i++) {
      const { cfg } = candidates[i]
      const result = settled[i]
      if (result.status === 'rejected') {
        errors.push(`${cfg.name}: ${result.reason?.message || '查询失败'}`)
        continue
      }
      const list = result.value
      if (!Array.isArray(list) || list.length === 0) continue
      if (!primaryMeta) {
        primaryMeta = {
          sourceId: cfg.id,
          sourceName: cfg.name,
          priority: cfg.priority,
          isMock: Boolean(cfg.isMock),
          fromCache: false,
          reserved: Boolean(cfg.reserved),
          fetchedAt: new Date().toISOString(),
        }
      }
      usedSources.push(`${cfg.name}(P${cfg.priority})`)
      for (const item of list) {
        const key = keyFn(item)
        const existing = seen.get(key)
        if (!existing) {
          seen.set(key, item)
        } else if (mergeFn) {
          seen.set(key, mergeFn(existing, item))
        }
      }
    }

    const merged = [...seen.values()]
    if (merged.length > 0 && primaryMeta) {
      primaryMeta.note = `合并源: ${usedSources.join(' > ')}`
      return { ok: true, data: merged, meta: primaryMeta }
    }

    return {
      ok: false,
      data: [],
      meta: {
        sourceId: 'none',
        sourceName: '无可用数据源',
        priority: 0,
        isMock: false,
        fromCache: false,
        fetchedAt: new Date().toISOString(),
      },
      error: errors.join('；') || `领域 ${domain} 无合并结果`,
    }
  }

  /**
   * 写入操作：按优先级尝试可写的已启用数据源（如 xbgd 失败或未配置 token 时自动落盘到 local）
   */
  async mutate<T>(
    domain: Planet.SourceDomain,
    fn: (adapter: SourceAdapter, ctx: SourceQueryContext) => Promise<T | null | undefined> | undefined
  ): Promise<Planet.SourceResult<T>> {
    const candidates = this.listSources(domain).filter(s => s.enabled)
    const errors: string[] = []

    for (const cfg of candidates) {
      const adapter = this.adapters.get(cfg.id)
      if (!adapter || !adapter.writable) continue
      try {
        const res = await fn(adapter, { config: cfg })
        if (res !== null && res !== undefined) {
          return {
            ok: true,
            data: res,
            meta: {
              sourceId: cfg.id,
              sourceName: cfg.name,
              priority: cfg.priority,
              isMock: Boolean(cfg.isMock),
              fromCache: false,
              fetchedAt: new Date().toISOString(),
            },
          }
        }
      } catch (err: any) {
        errors.push(`${cfg.name}: ${err?.message || '写入失败'}`)
      }
    }

    return {
      ok: false,
      meta: {
        sourceId: 'none',
        sourceName: '无可用写入源',
        priority: 0,
        isMock: false,
        fromCache: false,
        fetchedAt: new Date().toISOString(),
      },
      error: errors.join('；') || `领域 ${domain} 写入失败，请稍后重试`,
    }
  }
}

export const sourceManager = new DataSourceManager()
