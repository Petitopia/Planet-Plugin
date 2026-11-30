import type { Planet } from '#interface'
import type { IMiyousheClient, SourceAdapter, SourceQueryContext } from '../types.js'
import MysHygApi, { type MysHygOption } from '../../mysapi.js'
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
  async fetchNews(limit = 5): Promise<Planet.NewsItem[]> {
    return MOCK_NEWS.slice(0, limit)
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
  gids?: number
  enableReservedEndpoints?: boolean
}

/**
 * 基于 `MysHygApi`（默认假设 `game_biz = hyg_cn`）的米游社预留客户端实现。
 * - `fetchNews` 可直接调用通用 BBS 帖子列表接口（需提供有效 `forumId` / `gids`）；
 * - `fetchGachaRecords` / `fetchAccountNote` 对应星布谷地专属接口，在 `enableReservedEndpoints` 未开启或官方未开放时
 *   默认回退为 `reserved: true` 占位结构，开启后则通过 `MysHygApi` 请求对应预留端点。
 */
export class HygMiyousheClient implements IMiyousheClient {
  private readonly api: MysHygApi
  private readonly forumId: number
  private readonly gids: number
  private readonly enableReservedEndpoints: boolean
  private readonly fallback = new DefaultMockMiyousheClient()

  constructor(options: HygMiyousheClientOptions = {}) {
    this.api = new MysHygApi(options.uid || '0', options.cookie || '', options)
    this.forumId = options.forumId ?? 0
    this.gids = options.gids ?? 0
    this.enableReservedEndpoints = Boolean(options.enableReservedEndpoints)
  }

  getMysApi(): MysHygApi {
    return this.api
  }

  async fetchNews(limit = 5): Promise<Planet.NewsItem[]> {
    if (!this.forumId && !this.gids) {
      return this.fallback.fetchNews(limit)
    }
    const res = await this.api.getData<{ list?: any[] }>('bbsForumPosts', {
      query: {
        forum_id: this.forumId,
        gids: this.gids,
        is_good: false,
        is_hot: false,
        page_size: limit,
        sort_type: 1,
      },
    })
    const list = Array.isArray(res?.data?.list) ? res.data.list : []
    if (list.length === 0) {
      return []
    }
    return list.slice(0, limit).map((item: any, idx: number) => {
      const post = item?.post || item
      const postId = String(post?.post_id || idx)
      const createdAt = post?.created_at
        ? new Date(Number(post.created_at) * 1000).toISOString()
        : new Date().toISOString()
      return {
        id: `mys-hyg-${postId}`,
        title: String(post?.subject || '米游社动态'),
        summary: String(post?.content || post?.describe || '').slice(0, 140),
        url: `https://www.miyoushe.com/planet/article/${postId}`,
        kind: item?.is_official ? 'official' : 'hot',
        origin: '米游社 hyg_cn 版区',
        publishedAt: createdAt,
        isMock: false,
      }
    })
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
 * 米游社预留适配器（F13/F15/F19/F20）：
 * - 默认使用 DefaultMockMiyousheClient，所有数据均显式标记 isMock: true / reserved: true
 * - 内置 ≥30 分钟请求节流与失败指数退避（BackoffTracker）
 * - 待米游社官方接口开放后，只需调用 setMiyousheClient(realClient) 注入真实适配器即可无缝切换
 */
export class MiyousheAdapter implements SourceAdapter {
  readonly id = 'miyoushe'
  readonly writable = false
  private client: IMiyousheClient = new DefaultMockMiyousheClient()
  private backoff = new BackoffTracker(30 * 60 * 1000, 4 * 60 * 60 * 1000)
  private lastNewsCache: Planet.NewsItem[] = []

  setClient(client: IMiyousheClient): void {
    this.client = client
    this.backoff.reset()
  }

  resetClient(): void {
    this.client = new DefaultMockMiyousheClient()
    this.backoff.reset()
  }

  async getNews(ctx: SourceQueryContext): Promise<Planet.NewsItem[] | null> {
    const isMockClient = this.client instanceof DefaultMockMiyousheClient
    if (!isMockClient) {
      const gate = this.backoff.canRun()
      if (!gate.allowed && this.lastNewsCache.length > 0) {
        return this.lastNewsCache
      }
    }
    try {
      const items = await this.client.fetchNews(10)
      if (!isMockClient) {
        this.backoff.recordSuccess()
      }
      this.lastNewsCache = items
      return items
    } catch (err) {
      if (!isMockClient) {
        this.backoff.recordFailure()
      }
      if (this.lastNewsCache.length > 0) {
        return this.lastNewsCache
      }
      if (ctx.config.reserved) {
        return new DefaultMockMiyousheClient().fetchNews(10)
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
