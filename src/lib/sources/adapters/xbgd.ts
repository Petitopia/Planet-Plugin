import type { Planet } from '#interface'
import type { SourceAdapter, SourceQueryContext } from '../types.js'
import { fetchJson } from '../../../utils/http.js'
import { readCache, writeCache } from '../../storage.js'

const DEFAULT_BASE = 'https://xbgd.sanha2333.cn/api'

function computeVegCountdown(): { roundLabel: string; nextRefreshAt: string; countdownText: string } {
  const now = new Date()
  const next = new Date(now)
  if (now.getHours() < 8) {
    next.setHours(8, 0, 0, 0)
  } else if (now.getHours() < 20) {
    next.setHours(20, 0, 0, 0)
  } else {
    next.setDate(next.getDate() + 1)
    next.setHours(8, 0, 0, 0)
  }
  const diffMs = Math.max(0, next.getTime() - now.getTime())
  const hours = Math.floor(diffMs / 3600000)
  const mins = Math.floor((diffMs % 3600000) / 60000)
  const roundLabel = now.getHours() >= 8 && now.getHours() < 20 ? '日间轮次（08:00-20:00）' : '夜间轮次（20:00-08:00）'
  return {
    roundLabel,
    nextRefreshAt: next.toISOString(),
    countdownText: `${hours}小时${mins}分钟`,
  }
}

export class XbgdAdapter implements SourceAdapter {
  readonly id = 'xbgd'
  readonly writable = true

  private buildHeaders(cfg: Planet.SourceConfig): Record<string, string> {
    const headers: Record<string, string> = {}
    if (cfg.token) {
      headers['Authorization'] = `Bearer ${cfg.token}`
      headers['X-Service-Token'] = cfg.token
    }
    return headers
  }

  private base(cfg: Planet.SourceConfig): string {
    return (cfg.baseUrl || DEFAULT_BASE).replace(/\/+$/, '')
  }

  async getVegPrices(ctx: SourceQueryContext): Promise<Planet.VegPriceRound | null> {
    const base = this.base(ctx.config)
    const timeoutMs = ctx.config.timeoutMs ?? 8000
    const [ticketsRes, presetRes] = await Promise.all([
      fetchJson<any>(`${base}/tickets?type=vegetable-price&limit=20`, { timeoutMs }),
      fetchJson<any>(`${base}/admin/vegetable-preset/public`, { timeoutMs }),
    ])

    if (!ticketsRes.ok && !presetRes.ok) {
      const cached = readCache<Planet.VegPriceRound>(this.id, 'vegPrices')
      if (cached) {
        return cached.data
      }
      throw new Error(ticketsRes.error || '星光小站菜价接口不可达')
    }

    const rawItems: any[] = ticketsRes.data?.data?.items || ticketsRes.data?.data?.tickets || []
    const presets: string[] = Array.isArray(presetRes.data?.data) ? presetRes.data.data : []

    if (rawItems.length === 0) {
      const cached = readCache<Planet.VegPriceRound>(this.id, 'vegPrices')
      if (cached) return cached.data
      // 当站点本轮尚未收到玩家上报时，返回 null 让调用方回退到缓存或 Mock/本地示例
      return null
    }

    const items: Planet.VegPriceItem[] = rawItems.map((row: any) => {
      const price = Number(row.price ?? row.current_price ?? 0)
      const prevPrice = Number(row.prev_price ?? row.base_price ?? price)
      const changePct = prevPrice > 0 ? Number((((price - prevPrice) / prevPrice) * 100).toFixed(1)) : 0
      return {
        crop: String(row.crop_name ?? row.crop ?? row.name ?? '未知作物'),
        price,
        prevPrice,
        changePct,
        trend: changePct > 0 ? 'up' : changePct < 0 ? 'down' : 'flat',
        reporter: row.author_name || row.reporter || '社区玩家',
        updatedAt: row.created_at || row.updated_at || new Date().toISOString(),
      }
    })

    const round: Planet.VegPriceRound = {
      ...computeVegCountdown(),
      items,
      presets,
    }
    writeCache(this.id, 'vegPrices', round)
    return round
  }

  async getTeamPosts(ctx: SourceQueryContext): Promise<Planet.TeamPost[] | null> {
    const res = await fetchJson<any>(`${this.base(ctx.config)}/team-up`, {
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok) {
      const cached = readCache<Planet.TeamPost[]>(this.id, 'team')
      if (cached) return cached.data
      throw new Error(res.error || '星光小站组队接口异常')
    }
    const items: any[] = res.data?.data?.items || []
    if (!items.length) return null
    const mapped: Planet.TeamPost[] = items.map((r: any) => ({
      id: String(r.id),
      type: r.type === 'friend' ? 'friend' : 'team',
      title: String(r.title || r.content || '组队/交友'),
      content: String(r.description || r.content || r.title || ''),
      planetCode: r.planet_code || r.room_code,
      timeSlot: r.time_slot,
      authorQq: String(r.author_qq || ''),
      authorName: String(r.author_name || '星谷旅人'),
      status: r.status === 'closed' ? 'closed' : 'open',
      createdAt: String(r.created_at || new Date().toISOString()),
      source: '星光小站',
    }))
    writeCache(this.id, 'team', mapped)
    return mapped
  }

  async createTeamPost(post: Planet.TeamPost, ctx: SourceQueryContext): Promise<Planet.TeamPost | null> {
    if (!ctx.config.token) return null
    const res = await fetchJson<any>(`${this.base(ctx.config)}/team-up`, {
      method: 'POST',
      headers: this.buildHeaders(ctx.config),
      body: {
        title: post.title,
        description: post.content,
        planet_code: post.planetCode,
        time_slot: post.timeSlot,
        author_name: post.authorName,
        author_qq: post.authorQq,
      },
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok || !res.data?.success) {
      throw new Error(res.error || res.data?.message || '星光小站写入失败')
    }
    return {
      ...post,
      id: String(res.data?.data?.id || post.id),
      source: '星光小站',
    }
  }

  async getInvites(ctx: SourceQueryContext): Promise<Planet.InviteItem[] | null> {
    const res = await fetchJson<any>(`${this.base(ctx.config)}/invites`, {
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok) {
      const cached = readCache<Planet.InviteItem[]>(this.id, 'invites')
      if (cached) return cached.data
      throw new Error(res.error || '星光小站邀请码接口异常')
    }
    const items: any[] = res.data?.data?.items || []
    if (!items.length) return null
    const mapped: Planet.InviteItem[] = items.map((r: any) => ({
      id: String(r.id),
      code: String(r.code || '').toUpperCase(),
      activity: String(r.activity || 'star_gift'),
      url: String(r.url || `https://planet.mihoyo.com/?shareCode=${r.code}`),
      authorQq: String(r.author_qq || ''),
      authorName: String(r.author_name || '社区玩家'),
      pinned: Boolean(r.pinned),
      status: 'active',
      createdAt: String(r.created_at || new Date().toISOString()),
      source: '星光小站',
    }))
    writeCache(this.id, 'invites', mapped)
    return mapped
  }

  async createInvite(invite: Planet.InviteItem, ctx: SourceQueryContext): Promise<Planet.InviteItem | null> {
    if (!ctx.config.token) return null
    const res = await fetchJson<any>(`${this.base(ctx.config)}/invites`, {
      method: 'POST',
      headers: this.buildHeaders(ctx.config),
      body: {
        code: invite.code,
        activity: invite.activity,
        url: invite.url,
        author_name: invite.authorName,
      },
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok || !res.data?.success) {
      throw new Error(res.error || res.data?.message || '星光小站邀请码写入失败')
    }
    return { ...invite, id: String(res.data?.data?.id || invite.id), source: '星光小站' }
  }

  async getTrades(
    type: 'consignment' | 'wanted' | 'all',
    ctx: SourceQueryContext
  ): Promise<Planet.TradeItem[] | null> {
    const base = this.base(ctx.config)
    const timeoutMs = ctx.config.timeoutMs ?? 8000
    const endpoints: { kind: 'consignment' | 'wanted'; url: string }[] = []
    if (type === 'consignment' || type === 'all') {
      endpoints.push({ kind: 'consignment', url: `${base}/shop/consignment/items` })
    }
    if (type === 'wanted' || type === 'all') {
      endpoints.push({ kind: 'wanted', url: `${base}/shop/wanted/items` })
    }

    const results = await Promise.all(endpoints.map(ep => fetchJson<any>(ep.url, { timeoutMs })))
    if (results.every(r => !r.ok)) {
      const cached = readCache<Planet.TradeItem[]>(this.id, `trade_${type}`)
      if (cached) return cached.data
      throw new Error(results[0]?.error || '星光小站寄售/求购接口异常')
    }

    const list: Planet.TradeItem[] = []
    results.forEach((res, idx) => {
      if (!res.ok) return
      const kind = endpoints[idx].kind
      const rows: any[] = res.data?.data?.items || []
      for (const r of rows) {
        list.push({
          id: String(r.id),
          type: kind,
          itemName: String(r.item_name || r.itemName || r.title || '未知物品'),
          quantity: Number(r.quantity || r.item_count || 1),
          priceRef: r.price_ref || r.price ? String(r.price_ref || r.price) : undefined,
          note: r.note || r.description || (r.star_code ? `星球码: ${r.star_code}` : undefined),
          authorQq: String(r.author_qq || ''),
          authorName: String(r.author_name || '星谷玩家'),
          status: r.status === 'closed' ? 'closed' : 'open',
          createdAt: String(r.created_at || new Date().toISOString()),
          source: '星光小站',
        })
      }
    })

    if (!list.length) return null
    writeCache(this.id, `trade_${type}`, list)
    return list
  }

  async getRankings(species: string | undefined, ctx: SourceQueryContext): Promise<Planet.RankingEntry[] | null> {
    const res = await fetchJson<any>(`${this.base(ctx.config)}/rankings/top`, {
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok) {
      const cached = readCache<Planet.RankingEntry[]>(this.id, 'ranking')
      if (cached) return cached.data
      throw new Error(res.error || '星光小站排行榜接口异常')
    }

    const groups: any[] = res.data?.data?.groups || []
    const entries: Planet.RankingEntry[] = []
    for (const g of groups) {
      const cat = String(g.category || '其他')
      const items: any[] = g.size?.items || g.items || []
      for (const r of items) {
        entries.push({
          id: String(r.id),
          species: String(r.creature_name || r.item_name || r.species || r.related_name || '未知物种'),
          category: cat,
          sizeCm: Number(r.size || r.size_cm || r.related_value || 0),
          playerName: String(r.player_name || r.author_name || '匿名玩家'),
          playerQq: String(r.author_qq || ''),
          status: 'approved',
          updatedAt: String(r.updated_at || r.created_at || new Date().toISOString()),
          source: '星光小站',
        })
      }
    }

    if (!entries.length) return null
    writeCache(this.id, 'ranking', entries)
    if (!species) return entries
    const q = species.trim().toLowerCase()
    return entries.filter(e => e.species.toLowerCase().includes(q))
  }

  async getShopReports(ctx: SourceQueryContext): Promise<Planet.ShopReport[] | null> {
    const res = await fetchJson<any>(`${this.base(ctx.config)}/shop/shop/items`, {
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok) {
      const cached = readCache<Planet.ShopReport[]>(this.id, 'shop')
      if (cached) return cached.data
      throw new Error(res.error || '星光小站商店接口异常')
    }
    const rows: any[] = res.data?.data?.items || []
    if (!rows.length) return null
    const mapped: Planet.ShopReport[] = rows.map((r: any) => ({
      id: String(r.id),
      shopType: r.shop_type === 'tv' ? 'tv' : 'glenn',
      items: Array.isArray(r.items) ? r.items : [String(r.item_name || r.title || '商店商品')],
      note: r.note || r.description,
      authorQq: String(r.author_qq || ''),
      authorName: String(r.author_name || '星谷玩家'),
      status: 'approved',
      reportedAt: String(r.created_at || new Date().toISOString()),
      source: '星光小站',
    }))
    writeCache(this.id, 'shop', mapped)
    return mapped
  }

  async getPlanetShares(ctx: SourceQueryContext): Promise<Planet.PlanetShare[] | null> {
    const res = await fetchJson<any>(`${this.base(ctx.config)}/planet-share`, {
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok) {
      const cached = readCache<Planet.PlanetShare[]>(this.id, 'planetShare')
      if (cached) return cached.data
      throw new Error(res.error || '星光小站星球分享接口异常')
    }
    const rows: any[] = res.data?.data?.items || []
    if (!rows.length) return null
    const mapped: Planet.PlanetShare[] = rows.map((r: any) => {
      const title = String(r.title || '星球分享')
      const codeMatch = title.match(/\d{4,10}/)
      const code = String(r.workshop_code || r.share_code || codeMatch?.[0] || r.id)
      return {
        id: String(r.id),
        code,
        title,
        description: String(r.description || ''),
        authorQq: String(r.author_qq || ''),
        authorName: String(r.author_name || '建筑师'),
        verifiedWithWorkshop: Boolean(r.verified),
        workshopUrl: `https://petitmaker.com.cn/?id=${encodeURIComponent(code)}`,
        siteUrl: `https://xbgd.sanha2333.cn/planet-share/${encodeURIComponent(String(r.id))}`,
        createdAt: String(r.created_at || new Date().toISOString()),
        source: '星光小站',
      }
    })
    writeCache(this.id, 'planetShare', mapped)
    return mapped
  }

  async getItems(ctx: SourceQueryContext): Promise<Planet.CodexItem[] | null> {
    const res = await fetchJson<any>(`${this.base(ctx.config)}/rankings/search-codex?q=&limit=50`, {
      timeoutMs: ctx.config.timeoutMs ?? 8000,
    })
    if (!res.ok || !Array.isArray(res.data?.data) || !res.data.data.length) {
      return null
    }
    const catMap: Record<string, string> = {
      fish: '鱼',
      marine: '海洋生物',
      insect: '昆虫',
      furniture: '家具',
      gift: '礼物',
      recipe: '料理',
    }
    return res.data.data.map((r: any) => ({
      id: String(r.id),
      name: String(r.name),
      aliases: [],
      category: catMap[r.category] || String(r.category || '其他'),
      quality: String(r.level || '普通'),
      obtain: {
        time: String(r.time || '全天'),
        weather: String(r.weather || '任意天气'),
        place: String(r.location || r.region || '未记录'),
        season: '全季节',
      },
      usage: ['图鉴收集', '出售'],
      sellPriority: '按需求保留或出售',
      sizeRange: r.size ? String(r.size) : undefined,
      source: '星光小站 codex',
      verified: 'beta' as const,
      updatedAt: '2026-11-29',
    }))
  }
}
