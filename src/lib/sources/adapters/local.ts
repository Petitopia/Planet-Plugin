import type { Planet } from '#interface'
import type { SourceAdapter, SourceQueryContext } from '../types.js'
import fs from 'fs'
import path from 'path'
import { resourcesPath } from '../../path.js'
import { readJson, writeJson } from '../../storage.js'

const DATA_DIR = path.join(resourcesPath, 'data')

interface CachedStaticFile {
  mtimeMs: number
  data: any
}

const staticCache = new Map<string, CachedStaticFile>()

function loadStatic<T>(filename: string, fallback: T): T {
  const fullPath = path.join(DATA_DIR, filename)
  try {
    if (!fs.existsSync(fullPath)) return fallback
    const stat = fs.statSync(fullPath)
    const cached = staticCache.get(filename)
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.data as T
    }
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T
    staticCache.set(filename, { mtimeMs: stat.mtimeMs, data: parsed })
    return parsed
  } catch {
    return fallback
  }
}

export class LocalAdapter implements SourceAdapter {
  readonly id = 'local'
  readonly writable = true

  async getRecipes(): Promise<Planet.Recipe[]> {
    return loadStatic<Planet.Recipe[]>('recipes.json', [])
  }

  async getItems(): Promise<Planet.CodexItem[]> {
    return loadStatic<Planet.CodexItem[]>('items.json', [])
  }

  async getNeighbors(): Promise<Planet.NeighborInfo[]> {
    return loadStatic<Planet.NeighborInfo[]>('neighbors.json', [])
  }

  async getIslands(): Promise<Planet.IslandInfo[]> {
    return loadStatic<Planet.IslandInfo[]>('islands.json', [])
  }

  async getCrossbreed(): Promise<Planet.CrossbreedRule[]> {
    return loadStatic<Planet.CrossbreedRule[]>('crossbreed.json', [])
  }

  async getGuides(): Promise<Planet.GuideDay[]> {
    return loadStatic<Planet.GuideDay[]>('guides.json', [])
  }

  async getCodes(): Promise<Planet.RedeemCode[]> {
    return loadStatic<Planet.RedeemCode[]>('codes.json', [])
  }

  async getTeamPosts(): Promise<Planet.TeamPost[] | null> {
    const rows = readJson<Planet.TeamPost[]>('ugc/team.json', [])
    return rows.length ? rows : null
  }

  async createTeamPost(post: Planet.TeamPost): Promise<Planet.TeamPost> {
    const rows = readJson<Planet.TeamPost[]>('ugc/team.json', [])
    rows.unshift(post)
    writeJson('ugc/team.json', rows)
    return post
  }

  async closeTeamPost(id: string, actorQq: string, isAdmin: boolean): Promise<{ ok: boolean; reason?: string }> {
    const rows = readJson<Planet.TeamPost[]>('ugc/team.json', [])
    const target = rows.find(r => r.id === id)
    if (!target) return { ok: false, reason: `未找到编号为 ${id} 的组队/交友记录` }
    if (!isAdmin && target.authorQq !== actorQq) {
      return { ok: false, reason: '仅发布者本人或管理员可关闭该条记录' }
    }
    target.status = 'closed'
    writeJson('ugc/team.json', rows)
    return { ok: true }
  }

  async getInvites(): Promise<Planet.InviteItem[] | null> {
    const rows = readJson<Planet.InviteItem[]>('ugc/invites.json', [])
    return rows.length ? rows : null
  }

  async createInvite(invite: Planet.InviteItem): Promise<Planet.InviteItem> {
    const rows = readJson<Planet.InviteItem[]>('ugc/invites.json', [])
    const deduped = rows.filter(r => r.code !== invite.code)
    deduped.unshift(invite)
    writeJson('ugc/invites.json', deduped)
    return invite
  }

  async removeInvite(id: string, actorQq: string, isAdmin: boolean): Promise<{ ok: boolean; reason?: string }> {
    const rows = readJson<Planet.InviteItem[]>('ugc/invites.json', [])
    const target = rows.find(r => r.id === id || r.code === id.toUpperCase())
    if (!target) return { ok: false, reason: `未找到邀请码 ${id}` }
    if (!isAdmin && target.authorQq !== actorQq) {
      return { ok: false, reason: '仅发布者本人或管理员可下架该邀请码' }
    }
    target.status = 'removed'
    writeJson('ugc/invites.json', rows)
    return { ok: true }
  }

  async pinInvite(id: string): Promise<{ ok: boolean; reason?: string }> {
    const rows = readJson<Planet.InviteItem[]>('ugc/invites.json', [])
    const target = rows.find(r => r.id === id || r.code === id.toUpperCase())
    if (!target) return { ok: false, reason: `未找到邀请码 ${id}` }
    target.pinned = true
    writeJson('ugc/invites.json', rows)
    return { ok: true }
  }

  async getTrades(type: 'consignment' | 'wanted' | 'all'): Promise<Planet.TradeItem[] | null> {
    const rows = readJson<Planet.TradeItem[]>('ugc/trade.json', [])
    const filtered = type === 'all' ? rows : rows.filter(r => r.type === type)
    return filtered.length ? filtered : null
  }

  async createTrade(trade: Planet.TradeItem): Promise<Planet.TradeItem> {
    const rows = readJson<Planet.TradeItem[]>('ugc/trade.json', [])
    rows.unshift(trade)
    writeJson('ugc/trade.json', rows)
    return trade
  }

  async closeTrade(id: string, actorQq: string, isAdmin: boolean): Promise<{ ok: boolean; reason?: string }> {
    const rows = readJson<Planet.TradeItem[]>('ugc/trade.json', [])
    const target = rows.find(r => r.id === id)
    if (!target) return { ok: false, reason: `未找到编号为 ${id} 的交易信息` }
    if (!isAdmin && target.authorQq !== actorQq) {
      return { ok: false, reason: '仅发布者本人或管理员可关闭该条交易' }
    }
    target.status = 'closed'
    writeJson('ugc/trade.json', rows)
    return { ok: true }
  }

  async getRankings(species: string | undefined): Promise<Planet.RankingEntry[] | null> {
    const rows = readJson<Planet.RankingEntry[]>('ugc/ranking.json', [])
    if (!rows.length) return null
    if (!species) return rows
    const q = species.trim().toLowerCase()
    return rows.filter(r => r.species.toLowerCase().includes(q))
  }

  async submitRanking(entry: Planet.RankingEntry): Promise<Planet.RankingEntry> {
    const rows = readJson<Planet.RankingEntry[]>('ugc/ranking.json', [])
    const existingIdx = rows.findIndex(
      r => r.playerQq === entry.playerQq && r.species === entry.species && r.status === entry.status
    )
    if (existingIdx >= 0) {
      if (entry.sizeCm > rows[existingIdx].sizeCm) {
        rows[existingIdx] = entry
      } else {
        return rows[existingIdx]
      }
    } else {
      rows.push(entry)
    }
    writeJson('ugc/ranking.json', rows)
    return entry
  }

  async getShopReports(): Promise<Planet.ShopReport[] | null> {
    const rows = readJson<Planet.ShopReport[]>('ugc/shop.json', [])
    return rows.length ? rows : null
  }

  async createShopReport(report: Planet.ShopReport): Promise<Planet.ShopReport> {
    const rows = readJson<Planet.ShopReport[]>('ugc/shop.json', [])
    rows.unshift(report)
    writeJson('ugc/shop.json', rows)
    return report
  }

  async getPlanetShares(): Promise<Planet.PlanetShare[] | null> {
    const rows = readJson<Planet.PlanetShare[]>('ugc/planetShare.json', [])
    return rows.length ? rows : null
  }

  async createPlanetShare(share: Planet.PlanetShare): Promise<Planet.PlanetShare> {
    const rows = readJson<Planet.PlanetShare[]>('ugc/planetShare.json', [])
    rows.unshift(share)
    writeJson('ugc/planetShare.json', rows)
    return share
  }

  async getVegPrices(_ctx: SourceQueryContext): Promise<Planet.VegPriceRound | null> {
    const localPrices = readJson<Planet.VegPriceRound | null>('ugc/vegPrices.json', null)
    return localPrices
  }
}
