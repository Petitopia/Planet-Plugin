import type { Planet } from '#interface'

export interface SourceQueryContext {
  config: Planet.SourceConfig
}

export interface NewsQueryOptions {
  kind?: 'all' | 'official' | 'hot' | 'guide'
  limit?: number
}

export interface IMiyousheClient {
  fetchNews(limit?: number, options?: NewsQueryOptions): Promise<Planet.NewsItem[]>
  fetchCodes(): Promise<Planet.RedeemCode[]>
  fetchGachaRecords(uid: string): Promise<Planet.ReservedGachaSummary>
  fetchAccountNote(uid: string): Promise<Planet.ReservedAccountNote>
}

export interface SourceAdapter {
  readonly id: string
  readonly writable?: boolean

  getRecipes?(ctx: SourceQueryContext): Promise<Planet.Recipe[] | null>
  getItems?(ctx: SourceQueryContext): Promise<Planet.CodexItem[] | null>
  getNeighbors?(ctx: SourceQueryContext): Promise<Planet.NeighborInfo[] | null>
  getIslands?(ctx: SourceQueryContext): Promise<Planet.IslandInfo[] | null>
  getCrossbreed?(ctx: SourceQueryContext): Promise<Planet.CrossbreedRule[] | null>
  getGuides?(ctx: SourceQueryContext): Promise<Planet.GuideDay[] | null>
  getCodes?(ctx: SourceQueryContext): Promise<Planet.RedeemCode[] | null>

  getVegPrices?(ctx: SourceQueryContext): Promise<Planet.VegPriceRound | null>
  getTeamPosts?(ctx: SourceQueryContext): Promise<Planet.TeamPost[] | null>
  createTeamPost?(post: Planet.TeamPost, ctx: SourceQueryContext): Promise<Planet.TeamPost | null>
  closeTeamPost?(id: string, actorQq: string, isAdmin: boolean, ctx: SourceQueryContext): Promise<{ ok: boolean; reason?: string }>

  getInvites?(ctx: SourceQueryContext): Promise<Planet.InviteItem[] | null>
  createInvite?(invite: Planet.InviteItem, ctx: SourceQueryContext): Promise<Planet.InviteItem | null>
  removeInvite?(id: string, actorQq: string, isAdmin: boolean, ctx: SourceQueryContext): Promise<{ ok: boolean; reason?: string }>
  pinInvite?(id: string, ctx: SourceQueryContext): Promise<{ ok: boolean; reason?: string }>

  getTrades?(type: 'consignment' | 'wanted' | 'all', ctx: SourceQueryContext): Promise<Planet.TradeItem[] | null>
  createTrade?(trade: Planet.TradeItem, ctx: SourceQueryContext): Promise<Planet.TradeItem | null>
  closeTrade?(id: string, actorQq: string, isAdmin: boolean, ctx: SourceQueryContext): Promise<{ ok: boolean; reason?: string }>

  getRankings?(species: string | undefined, ctx: SourceQueryContext): Promise<Planet.RankingEntry[] | null>
  submitRanking?(entry: Planet.RankingEntry, ctx: SourceQueryContext): Promise<Planet.RankingEntry | null>

  getShopReports?(ctx: SourceQueryContext): Promise<Planet.ShopReport[] | null>
  createShopReport?(report: Planet.ShopReport, ctx: SourceQueryContext): Promise<Planet.ShopReport | null>

  getPlanetShares?(ctx: SourceQueryContext): Promise<Planet.PlanetShare[] | null>
  createPlanetShare?(share: Planet.PlanetShare, ctx: SourceQueryContext): Promise<Planet.PlanetShare | null>

  getNews?(ctx: SourceQueryContext, options?: NewsQueryOptions): Promise<Planet.NewsItem[] | null>
  getGachaSummary?(uid: string, ctx: SourceQueryContext): Promise<Planet.ReservedGachaSummary | null>
  getAccountNote?(uid: string, ctx: SourceQueryContext): Promise<Planet.ReservedAccountNote | null>
}
