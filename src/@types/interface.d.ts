export type * from './yunzai/global.d.ts'
export type * from './yunzai/message.d.ts'

/** 插件配置 */
export namespace Config {
  export interface KeyValue {
    config: config
    priority: priority
    sources: sources
    alias: alias
    subscribe: subscribe
    device: device
  }

  export interface config {
    render: {
      /** 渲染精度 (50-200) */
      scale: number
    }
    /** 提示类消息撤回时间（秒），0 为不撤回 */
    recallMsg: number
    query: {
      /** 允许查询他人信息 */
      others: boolean
    }
    buttons: {
      /** 是否在 QQBot 环境启用快捷交互按钮 */
      enable: boolean
    }
    update: {
      /** 自动查询更新 */
      autoCheck: boolean
      /** 自动查询更新Cron表达式 */
      cron: string
    }
    safety: {
      /** 风险词列表 */
      riskWords: string[]
      /** 速播报白名单关键词 */
      whitelistWords: string[]
      /** 每日每人星念上限 */
      wishDailyLimit: number
      /** UGC 发布冷却时间（秒） */
      ugcCooldownSec: number
    }
    ai: {
      /** 是否启用外部 LLM 兜底 */
      enableLlm: boolean
      /** OpenAI 兼容接口地址 */
      apiBase: string
      /** API Key */
      apiKey: string
      /** 模型名称 */
      model: string
    }
    experimental: {
      /** 是否注册待验证实验性指令 (F19/F20) */
      reservedCommands: boolean
    }
  }

  export interface priority {
    help: number
    bind: number
    recipe: number
    vegPrice: number
    team: number
    codex: number
    invite: number
    guide: number
    trade: number
    ranking: number
    neighbor: number
    island: number
    shop: number
    news: number
    crossbreed: number
    code: number
    collect: number
    wish: number
    planet: number
    ask: number
    manage: number
    update: number
    [key: string]: number
  }

  export interface sources {
    items: Record<string, Planet.SourceConfig>
  }

  export interface alias {
    [canonicalName: string]: string[]
  }

  export interface subscribe {
    /** 菜价提醒 cron */
    vegPriceCron: string
    /** 每日开荒/必做提醒 cron */
    dailyGuideCron: string
    /** 米游社资讯拉取/推送 cron */
    newsCron: string
    /** 友邻生日提醒 cron */
    birthdayCron: string
    /** 菜价每日轮次时刻 */
    vegPriceRounds: string[]
    /** 刷新前多少分钟提醒 */
    remindMinutesBefore: number
    /** 开启菜价推送的群列表 */
    vegPriceGroups: string[]
    /** 开启每日提醒的群列表 */
    dailyGuideGroups: string[]
    /** 开启资讯推送的群列表 */
    newsGroups: string[]
    /** 开启生日推送的群列表 */
    birthdayGroups: string[]
  }

  export interface device {
    productName: string
    productType: string
    modelName: string
    osVersion: string | number
    deviceInfo: string
    board: string
  }
}

/** Planet-Plugin 领域模型 */
export namespace Planet {
  export type SourceDomain =
    | 'recipes'
    | 'items'
    | 'neighbors'
    | 'islands'
    | 'crossbreed'
    | 'guides'
    | 'codes'
    | 'shop'
    | 'vegPrices'
    | 'team'
    | 'invites'
    | 'trade'
    | 'ranking'
    | 'planetShare'
    | 'news'
    | 'gacha'
    | 'account'

  export interface SourceConfig {
    id: string
    name: string
    enabled: boolean
    /** 优先级 (0-100，数值越大优先级越高) */
    priority: number
    baseUrl?: string
    token?: string
    timeoutMs?: number
    cacheTtlSec?: number
    reserved?: boolean
    isMock?: boolean
    domains: SourceDomain[]
    description?: string
  }

  export interface SourceMeta {
    sourceId: string
    sourceName: string
    priority: number
    isMock: boolean
    fromCache: boolean
    reserved?: boolean
    fetchedAt: string
    note?: string
  }

  export interface SourceResult<T> {
    ok: boolean
    data?: T
    meta: SourceMeta
    error?: string
  }

  export interface BaseRecord {
    id: string
    name: string
    aliases: string[]
    category: string
    source: string
    verified: boolean | 'official' | 'beta' | 'community' | 'unverified'
    updatedAt: string
  }

  export interface RecipeSlot {
    type: string
    quality: string
    anyOf?: string[]
  }

  export interface RecipeEffect {
    name: string
    tier: string
    desc: string
  }

  export interface Recipe extends BaseRecord {
    enName?: string
    level: number
    cooker: '煮锅' | '榨汁机' | '烤箱' | string
    stamina: number
    slots: RecipeSlot[]
    effects: RecipeEffect[]
    unlock: string
  }

  export interface CodexItem extends BaseRecord {
    quality: string
    obtain: {
      time: string
      weather: string
      place: string
      season: string
    }
    usage: string[]
    sellPriority: string
    sellPrice?: number
    sizeRange?: string
    description?: string
  }

  export interface NeighborInfo extends BaseRecord {
    job: string
    unlock: string
    buff: string
    giftLikes: string[]
    giftDislikes: string[]
    birthday: string
    commission: {
      unlockHeart: number
      dailyLimit: number
      desc: string
    }
  }

  export interface IslandInfo extends BaseRecord {
    galaxy: '禾夏' | '塔法' | '沐雪' | string
    specialties: string[]
    batteryCost: '低' | '中' | '高' | string
    unlock: string
    priority: string
    notes?: string
  }

  export interface CrossbreedRule extends BaseRecord {
    ruleType: 'flower' | 'mutation'
    inputs: string[]
    outputs: string[]
    layout: string
    precondition: string
    probNote: string
  }

  export interface GuideTask {
    title: string
    priority: '高' | '中' | '低' | string
    doneCondition: string
    source: string
    verified: boolean | string
  }

  export interface GuideDay extends BaseRecord {
    day: number
    tasks: GuideTask[]
    pitfalls: string[]
    dailyMustDo?: GuideTask[]
  }

  export interface RedeemCode extends BaseRecord {
    code: string
    origin: string
    validUntil: string
    reward: string
    status: 'active' | 'expired' | 'pending'
    server?: string
    note?: string
  }

  export interface VegPriceItem {
    crop: string
    price: number
    prevPrice: number
    changePct: number
    trend: 'up' | 'down' | 'flat'
    reporter?: string
    updatedAt: string
    history?: number[]
  }

  export interface VegPriceRound {
    roundLabel: string
    nextRefreshAt: string
    countdownText: string
    items: VegPriceItem[]
    presets?: string[]
  }

  export interface TeamPost {
    id: string
    type: 'team' | 'friend'
    title: string
    content: string
    planetCode?: string
    timeSlot?: string
    authorQq: string
    authorName: string
    status: 'open' | 'closed' | 'pending_review'
    createdAt: string
    source?: string
    isMock?: boolean
  }

  export interface InviteItem {
    id: string
    code: string
    activity: string
    url: string
    authorQq: string
    authorName: string
    pinned?: boolean
    status: 'active' | 'removed' | 'pending_review'
    createdAt: string
    source?: string
    isMock?: boolean
  }

  export interface TradeItem {
    id: string
    type: 'consignment' | 'wanted'
    itemName: string
    itemId?: string
    quantity: number
    priceRef?: string
    note?: string
    authorQq: string
    authorName: string
    status: 'open' | 'closed' | 'pending_review'
    createdAt: string
    source?: string
    isMock?: boolean
  }

  export interface RankingEntry {
    id: string
    species: string
    category: string
    sizeCm: number
    catchCount?: number
    imageUrl?: string
    playerName: string
    playerQq: string
    status: 'approved' | 'pending_review'
    updatedAt: string
    source?: string
    isMock?: boolean
  }

  export interface ShopReport {
    id: string
    shopType: 'glenn' | 'tv' | 'gacha'
    items: string[]
    note?: string
    authorQq: string
    authorName: string
    status: 'approved' | 'pending_review'
    reportedAt: string
    source?: string
    isMock?: boolean
  }

  export interface NewsItem {
    id: string
    title: string
    summary: string
    url: string
    kind: 'official' | 'guide' | 'hot'
    origin: string
    publishedAt: string
    cover?: string
    author?: string
    label?: string
    isTop?: boolean
    viewCount?: number
    likeCount?: number
    replyCount?: number
    extractedCodes?: string[]
    isMock?: boolean
  }

  export interface WishNote {
    id: string
    content: string
    authorQq: string
    authorNickname?: string
    anonymous: boolean
    status: 'approved' | 'pending_review'
    createdAt: string
    replies: {
      id: string
      content: string
      authorQq: string
      createdAt: string
    }[]
  }

  export interface PlanetShare {
    id: string
    code: string
    title: string
    description: string
    imageUrl?: string
    authorQq: string
    authorName: string
    verifiedWithWorkshop: boolean
    workshopUrl: string
    siteUrl?: string
    createdAt: string
    source?: string
    isMock?: boolean
  }

  export interface BindInfo {
    qq: string
    uid: string
    starCode?: string
    nickname?: string
    planetName?: string
    boundAt: string
    updatedAt: string
  }

  export interface CollectProgress {
    qq: string
    collectedIds: string[]
    updatedAt: string
  }

  export interface ReservedGachaSummary {
    uid: string
    available: false
    reserved: true
    isMock: boolean
    totalPulls: number
    sinceLastS: number
    pityLimit: number
    distribution: Record<string, number>
    note: string
  }

  export interface ReservedAccountNote {
    uid: string
    available: false
    reserved: true
    isMock: boolean
    staminaCurrent: number
    staminaMax: number
    recoverAt?: string
    dailyCommissionsDone: number
    dailyCommissionsMax: number
    note: string
  }

  export interface playerCard {
    nickname: string
    game_uid: string
    level?: number
    region_name?: string
  }
}
