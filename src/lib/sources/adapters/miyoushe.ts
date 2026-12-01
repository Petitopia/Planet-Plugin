import type { Planet } from '#interface'
import type { IMiyousheClient, NewsQueryOptions, SourceAdapter, SourceQueryContext } from '../types.js'
import MysHygApi, { type MysHygOption } from '../../mysapi.js'
import { HYG_BBS_FORUM_MARKET, HYG_BBS_FORUM_OFFICIAL, HYG_BBS_GIDS } from '../../mysapi/api.js'
import { BackoffTracker } from '../../../utils/http.js'

const MOCK_NEWS: Planet.NewsItem[] = [
  {
    id: 'mys-mock-1',
    title: '【官方公告】《星布谷地》12 月 4 日全平台公测定档前瞻汇总（Mock 预留数据）',
    summary: '米游社官方暂未开放机器人直连 API，本条为预留适配器输出的模拟资讯：公测新增露卡树成长引导、星空街市联机上限 12 人，兑换码有效期至 2027-01-03。',
    url: 'https://www.miyoushe.com/planet/',
    kind: 'official',
    origin: '米游社 planet 版区（预留Mock）',
    publishedAt: '2026-11-29T12:00:00+08:00',
    extractedCodes: ['PETIT1204', 'STARPLANET2026'],
    isMock: true,
  },
  {
    id: 'mys-mock-2',
    title: '【连接测试回顾】友邻礼物偏好与星海旅行省电技巧整理（Mock 预留数据）',
    summary: '米游社社区热门攻略摘要：前期切勿出售木材、树胶与基础矿石；云果升心可缩短作物生长时间 15%，适合种菜流玩家优先培养。',
    url: 'https://www.miyoushe.com/planet/article/78277365',
    kind: 'guide',
    origin: '米游社 planet 版区（预留Mock）',
    publishedAt: '2026-11-28T18:30:00+08:00',
    isMock: true,
  },
  {
    id: 'mys-mock-3',
    title: '【热帖速递】蔬菜股市早晚轮次与跨星球高价囤货观察（Mock 预留数据）',
    summary: '玩家实测 08:00 与 20:00 行情刷新节点波动规律，建议在 19:50 前核对本轮溢价作物并及时跨星出手。',
    url: 'https://www.miyoushe.com/planet/',
    kind: 'hot',
    origin: '米游社 planet 版区（预留Mock）',
    publishedAt: '2026-11-27T20:10:00+08:00',
    isMock: true,
  },
]

const MOCK_CODES: Planet.RedeemCode[] = [
  {
    id: 'mys-code-1',
    name: '星布谷地公测前瞻码',
    aliases: [],
    category: '兑换码',
    code: 'PETIT1204',
    origin: '米游社官方前瞻（预留Mock）',
    validUntil: '2027-01-03',
    reward: '碎星币 x300、普通鱼饵 x5',
    status: 'active',
    source: '米游社（Mock）',
    verified: 'unverified',
    updatedAt: '2026-11-29',
  },
]

class DefaultMockMiyousheClient implements IMiyousheClient {
  async fetchNews(limit = 5, options: NewsQueryOptions = {}): Promise<Planet.NewsItem[]> {
    const kind = options.kind || 'all'
    const filtered = kind === 'all' ? MOCK_NEWS : MOCK_NEWS.filter(n => n.kind === kind)
    return (filtered.length ? filtered : MOCK_NEWS).slice(0, limit)
  }

  async fetchCodes(): Promise<Planet.RedeemCode[]> {
    return MOCK_CODES
  }

  async fetchGachaRecords(uid: string): Promise<Planet.ReservedGachaSummary> {
    return {
      uid,
      available: false,
      reserved: true,
      isMock: true,
      totalPulls: 42,
      sinceLastS: 12,
      pityLimit: 70,
      distribution: {
        典藏家具: 2,
        精致部件: 11,
        日常摆件: 29,
      },
      note: '米游社/官方抽卡导出接口暂未开放，当前为 F19 预留数据结构 Mock 演示。',
    }
  }

  async fetchAccountNote(uid: string): Promise<Planet.ReservedAccountNote> {
    return {
      uid,
      available: false,
      reserved: true,
      isMock: true,
      staminaCurrent: 125,
      staminaMax: 160,
      recoverAt: '约 2 小时 55 分钟后回满',
      dailyCommissionsDone: 3,
      dailyCommissionsMax: 4,
      note: '米游社星布谷地战绩/便签官方 API 暂未开放，当前为 F20 预留接口 Mock 演示。',
    }
  }
}

export interface HygMiyousheClientOptions extends MysHygOption {
  uid?: string
  cookie?: string
  forumId?: number
  marketForumId?: number
  gids?: number
  enableReservedEndpoints?: boolean
}

function cleanPostSummary(raw: unknown, maxLen = 140): string {
  const text = String(raw ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return '点击原文链接查看详细内容'
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text
}

function parseTimestampIso(raw: unknown): string {
  const num = Number(raw)
  if (!Number.isFinite(num) || num <= 0) return new Date().toISOString()
  const ms = num > 1e12 ? num : num * 1000
  return new Date(ms).toISOString()
}

function classifyPostKind(
  title: string,
  isOfficial: boolean,
  fallbackKind: 'official' | 'guide' | 'hot'
): 'official' | 'guide' | 'hot' {
  if (isOfficial) return 'official'
  if (/攻略|指南|汇总|教学|图鉴|教程/.test(title)) return 'guide'
  return fallbackKind
}

/**
 * 基于 `MysHygApi`（`game_biz = hyg_cn`，米游社 `gids = 10`）的米游社客户端实现。
 * - `fetchNews` 调用米游社星布谷地官方版区 (`forum_id=949`)、星空街市 (`forum_id=950`) 与首页聚合 (`home/new`) 接口；
 * - `fetchGachaRecords` / `fetchAccountNote` 对应星布谷地专属接口，在 `enableReservedEndpoints` 未开启或官方未开放时
 *   默认回退为 `reserved: true` 占位结构，开启后则通过 `MysHygApi` 请求对应预留端点。
 */
export class HygMiyousheClient implements IMiyousheClient {
  private readonly api: MysHygApi
  private readonly forumId: number
  private readonly marketForumId: number
  private readonly gids: number
  private readonly enableReservedEndpoints: boolean
  private readonly fallback = new DefaultMockMiyousheClient()

  constructor(options: HygMiyousheClientOptions = {}) {
    this.api = new MysHygApi(options.uid || '0', options.cookie || '', options)
    this.forumId = options.forumId ?? HYG_BBS_FORUM_OFFICIAL
    this.marketForumId = options.marketForumId ?? HYG_BBS_FORUM_MARKET
    this.gids = options.gids ?? HYG_BBS_GIDS
    this.enableReservedEndpoints = Boolean(options.enableReservedEndpoints)
  }

  getMysApi(): MysHygApi {
    return this.api
  }

  private mapForumPost(
    item: any,
    idx: number,
    originLabel: string,
    defaultKind: 'official' | 'guide' | 'hot'
  ): Planet.NewsItem {
    const post = item?.post || item
    const postId = String(post?.post_id || idx)
    const title = String(post?.subject || '米游社动态').trim()
    const isOfficial = Boolean(
      item?.is_official ||
        item?.user?.certification?.type === 1 ||
        Number(post?.f_forum_id) === HYG_BBS_FORUM_OFFICIAL
    )
    const cover = String(post?.cover || (Array.isArray(post?.images) && post.images[0]) || '').trim()
    const stat = item?.stat || {}

    return {
      id: `mys-hyg-${postId}`,
      title,
      summary: cleanPostSummary(post?.content || post?.describe),
      url: `https://www.miyoushe.com/planet/article/${postId}`,
      kind: classifyPostKind(title, isOfficial, defaultKind),
      origin: originLabel,
      publishedAt: parseTimestampIso(post?.created_at),
      ...(cover ? { cover } : {}),
      ...(item?.user?.nickname ? { author: String(item.user.nickname) } : {}),
      ...(typeof stat.view_num === 'number' ? { viewCount: stat.view_num } : {}),
      ...(typeof stat.like_num === 'number' ? { likeCount: stat.like_num } : {}),
      ...(typeof stat.reply_num === 'number' ? { replyCount: stat.reply_num } : {}),
      isMock: false,
    }
  }

  private async fetchForumPosts(
    forumId: number,
    opts: { isGood?: boolean; isHot?: boolean; pageSize?: number; originLabel: string; defaultKind: 'official' | 'guide' | 'hot' }
  ): Promise<Planet.NewsItem[]> {
    const res = await this.api.getData<{ list?: any[] }>('bbsForumPosts', {
      query: {
        forum_id: forumId,
        gids: this.gids,
        is_good: Boolean(opts.isGood),
        is_hot: Boolean(opts.isHot),
        page_size: opts.pageSize ?? 10,
        sort_type: 1,
      },
    })
    const list = Array.isArray(res?.data?.list) ? res.data.list : []
    return list.map((item, idx) => this.mapForumPost(item, idx, opts.originLabel, opts.defaultKind))
  }

  private async fetchHomeOfficial(): Promise<Planet.NewsItem[]> {
    const res = await this.api.getData<{ official?: { data?: any[] } }>('bbsHomeNew', {
      query: {
        gids: this.gids,
        parts: '1,3,4',
        device: 'OnePlus IN2025',
        cpu: 'placeholder',
        version: '3',
      },
    })
    const officialList = Array.isArray(res?.data?.official?.data) ? res.data.official.data : []
    return officialList.map((item: any, idx: number) => {
      const postId = String(item?.post_id || idx)
      const cover = String(item?.image_url || item?.image?.url || '').trim()
      return {
        id: `mys-hyg-${postId}`,
        title: String(item?.title || '星布谷地官方公告').trim(),
        summary: item?.label ? `米游社星布谷地官方${item.label}，点击原文查看完整内容` : '点击原文链接查看详细内容',
        url: `https://www.miyoushe.com/planet/article/${postId}`,
        kind: 'official' as const,
        origin: '米游社官方版区',
        publishedAt: parseTimestampIso(item?.date),
        ...(cover ? { cover } : {}),
        ...(item?.label ? { label: String(item.label) } : {}),
        ...(item?.is_top ? { isTop: true } : {}),
        author: '星布谷地',
        isMock: false,
      }
    })
  }

  async fetchNews(limit = 10, options: NewsQueryOptions = {}): Promise<Planet.NewsItem[]> {
    if (!this.forumId && !this.gids) {
      return this.fallback.fetchNews(limit)
    }

    const kind = options.kind || 'all'
    if (kind === 'hot' || kind === 'guide') {
      const items = await this.fetchForumPosts(this.marketForumId, {
        isHot: kind === 'hot',
        isGood: kind === 'guide',
        pageSize: limit,
        originLabel: '米游社星空街市',
        defaultKind: kind,
      })
      return items.slice(0, limit)
    }

    const tasks: Promise<Planet.NewsItem[]>[] = [
      this.fetchForumPosts(this.forumId, {
        pageSize: limit,
        originLabel: '米游社官方版区',
        defaultKind: 'official',
      }),
      this.fetchHomeOfficial(),
    ]
    if (kind === 'all' && this.marketForumId) {
      tasks.push(
        this.fetchForumPosts(this.marketForumId, {
          isHot: true,
          pageSize: Math.max(4, Math.ceil(limit / 2)),
          originLabel: '米游社星空街市',
          defaultKind: 'hot',
        })
      )
    }

    const settled = await Promise.allSettled(tasks)
    const forumOfficial = settled[0].status === 'fulfilled' ? settled[0].value : []
    const homeOfficial = settled[1].status === 'fulfilled' ? settled[1].value : []
    const marketHot = settled[2]?.status === 'fulfilled' ? settled[2].value : []

    if (settled.every(r => r.status === 'rejected')) {
      throw (settled[0] as PromiseRejectedResult).reason
    }

    const merged = new Map<string, Planet.NewsItem>()
    for (const item of forumOfficial) {
      merged.set(item.id, item)
    }
    for (const item of homeOfficial) {
      const existing = merged.get(item.id)
      if (existing) {
        merged.set(item.id, {
          ...existing,
          label: item.label || existing.label,
          isTop: item.isTop || existing.isTop,
          cover: existing.cover || item.cover,
        })
      } else {
        merged.set(item.id, item)
      }
    }
    for (const item of marketHot) {
      if (!merged.has(item.id)) {
        merged.set(item.id, item)
      }
    }

    return Array.from(merged.values())
      .sort((a, b) => {
        if (Boolean(a.isTop) !== Boolean(b.isTop)) return a.isTop ? -1 : 1
        if (kind === 'all' && a.kind !== b.kind) {
          if (a.kind === 'official') return -1
          if (b.kind === 'official') return 1
        }
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      })
      .slice(0, limit)
  }

  async fetchCodes(): Promise<Planet.RedeemCode[]> {
    return this.fallback.fetchCodes()
  }

  async fetchGachaRecords(uid: string): Promise<Planet.ReservedGachaSummary> {
    if (!this.enableReservedEndpoints) {
      return this.fallback.fetchGachaRecords(uid)
    }
    const api = uid === this.api.uid ? this.api : new MysHygApi(uid, this.api.cookie, { server: this.api.server, gameBiz: this.api.gameBiz })
    const res = await api.getData('hygGachaRecord', { gachaType: 1, endId: 0 })
    const list = Array.isArray(res?.data?.list) ? res.data.list : []
    return {
      uid,
      available: false,
      reserved: true,
      isMock: false,
      totalPulls: list.length,
      sinceLastS: 0,
      pityLimit: 70,
      distribution: {},
      note: '已通过 hyg_cn 预留接口拉取原始响应（数据结构待按星布谷地正式接口适配）。',
    }
  }

  async fetchAccountNote(uid: string): Promise<Planet.ReservedAccountNote> {
    if (!this.enableReservedEndpoints) {
      return this.fallback.fetchAccountNote(uid)
    }
    const api = uid === this.api.uid ? this.api : new MysHygApi(uid, this.api.cookie, { server: this.api.server, gameBiz: this.api.gameBiz })
    const res = await api.getData('hygNote')
    const d = res?.data || {}
    return {
      uid,
      available: false,
      reserved: true,
      isMock: false,
      staminaCurrent: Number(d.current_stamina ?? d.stamina ?? 0),
      staminaMax: Number(d.max_stamina ?? 160),
      dailyCommissionsDone: Number(d.daily_done ?? 0),
      dailyCommissionsMax: Number(d.daily_max ?? 4),
      note: '已通过 hyg_cn 预留便签接口拉取原始响应（字段映射待按星布谷地正式接口适配）。',
    }
  }
}

export function createHygMiyousheClient(options: HygMiyousheClientOptions = {}): HygMiyousheClient {
  return new HygMiyousheClient(options)
}

/**
 * 米游社星布谷地适配器（F13/F15/F19/F20）：
 * - 默认使用 HygMiyousheClient 请求米游社 gids=10（星布谷地）真实资讯与公告
 * - 内置 ≥30 分钟请求节流与失败指数退避（BackoffTracker），离线/异常时自动回退缓存或低优先级兜底源
 * - 支持通过 setClient(client) / resetClient() 注入或切换模拟客户端
 */
export class MiyousheAdapter implements SourceAdapter {
  readonly id = 'miyoushe'
  readonly writable = false
  private client: IMiyousheClient = createHygMiyousheClient()
  private backoff = new BackoffTracker(30 * 60 * 1000, 4 * 60 * 60 * 1000)
  private lastNewsCache = new Map<string, Planet.NewsItem[]>()

  setClient(client: IMiyousheClient): void {
    this.client = client
    this.backoff.reset()
    this.lastNewsCache.clear()
  }

  resetClient(): void {
    this.client = new DefaultMockMiyousheClient()
    this.backoff.reset()
    this.lastNewsCache.clear()
  }

  async getNews(ctx: SourceQueryContext, options: NewsQueryOptions = {}): Promise<Planet.NewsItem[] | null> {
    const isMockClient = this.client instanceof DefaultMockMiyousheClient
    const cacheKey = options.kind || 'all'
    const cached = this.lastNewsCache.get(cacheKey) || []

    if (!isMockClient) {
      const gate = this.backoff.canRun()
      if (!gate.allowed && cached.length > 0) {
        return cached
      }
    }
    try {
      const items = await this.client.fetchNews(options.limit ?? 10, options)
      if (!isMockClient) {
        this.backoff.recordSuccess()
      }
      if (items.length > 0) {
        this.lastNewsCache.set(cacheKey, items)
      }
      return items
    } catch (err) {
      if (!isMockClient) {
        this.backoff.recordFailure()
      }
      if (cached.length > 0) {
        return cached
      }
      if (ctx.config.reserved) {
        return new DefaultMockMiyousheClient().fetchNews(options.limit ?? 10, options)
      }
      throw err
    }
  }

  async getCodes(): Promise<Planet.RedeemCode[] | null> {
    return this.client.fetchCodes()
  }

  async getGachaSummary(uid: string): Promise<Planet.ReservedGachaSummary | null> {
    return this.client.fetchGachaRecords(uid)
  }

  async getAccountNote(uid: string): Promise<Planet.ReservedAccountNote | null> {
    return this.client.fetchAccountNote(uid)
  }
}

export const miyousheAdapter = new MiyousheAdapter()
