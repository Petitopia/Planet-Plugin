import settings from '../lib/settings.js'

/**
 * 读取别名表并返回「别名 -> 规范名」映射
 */
export function buildAliasMap(): Map<string, string> {
  const raw = settings.getConfig('alias') || {}
  const map = new Map<string, string>()
  for (const [canonical, aliases] of Object.entries(raw)) {
    map.set(canonical.toLowerCase(), canonical)
    if (Array.isArray(aliases)) {
      for (const a of aliases) {
        if (typeof a === 'string' && a.trim()) {
          map.set(a.trim().toLowerCase(), canonical)
        }
      }
    }
  }
  return map
}

/**
 * 将输入词解析为规范名（若无命中则返回原词）
 */
export function resolveAlias(query: string): string {
  const q = (query || '').trim()
  if (!q) return ''
  const map = buildAliasMap()
  return map.get(q.toLowerCase()) || q
}

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i)
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]
    dp[0] = i
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j]
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost)
      prev = tmp
    }
  }
  return dp[n]
}

export interface SearchCandidate<T> {
  item: T
  score: number
}

/**
 * 通用模糊匹配器：支持别名、前缀/子串匹配及编辑距离排序
 */
export function fuzzySearch<T extends { name: string; aliases?: string[] }>(
  items: T[],
  rawQuery: string,
  limit = 10
): { exact: T[]; fuzzy: T[]; topSuggestions: T[] } {
  const q = (rawQuery || '').trim().toLowerCase()
  const canonical = resolveAlias(rawQuery).toLowerCase()
  if (!q) {
    return { exact: [], fuzzy: items.slice(0, limit), topSuggestions: [] }
  }

  const exact: T[] = []
  const scored: SearchCandidate<T>[] = []

  for (const item of items) {
    const nameLower = item.name.toLowerCase()
    const aliasesLower = (item.aliases || []).map(a => a.toLowerCase())
    if (
      nameLower === q ||
      nameLower === canonical ||
      aliasesLower.includes(q) ||
      aliasesLower.includes(canonical)
    ) {
      exact.push(item)
      continue
    }

    let bestScore = -1
    if (nameLower.includes(q) || nameLower.includes(canonical)) {
      bestScore = nameLower.startsWith(q) || nameLower.startsWith(canonical) ? 90 : 75
    } else if (aliasesLower.some(a => a.includes(q) || a.includes(canonical))) {
      bestScore = 70
    } else {
      const dist = Math.min(
        levenshtein(q, nameLower),
        levenshtein(canonical, nameLower)
      )
      const maxLen = Math.max(q.length, nameLower.length, 1)
      const sim = Math.round((1 - dist / maxLen) * 60)
      if (sim >= 20 || dist <= 2) {
        bestScore = Math.max(sim, 15)
      }
    }

    if (bestScore > 0) {
      scored.push({ item, score: bestScore })
    }
  }

  scored.sort((a, b) => b.score - a.score)
  const fuzzy = scored.slice(0, limit).map(s => s.item)

  if (exact.length === 0 && fuzzy.length === 0) {
    const fallback = items
      .map(item => ({
        item,
        dist: levenshtein(canonical, item.name.toLowerCase()),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3)
      .map(x => x.item)
    return { exact: [], fuzzy: [], topSuggestions: fallback }
  }

  const topSuggestions = (fuzzy.length > 0 ? fuzzy : items).slice(0, 3)
  return { exact, fuzzy, topSuggestions }
}


/** 通用模糊筛：按名称做大小写/前缀/子串/编辑距离匹配，返回对象数组（去重） */
export function fuzzyFilter<T>(items: T[], rawQuery: string, getName: (t: T) => string, limit = 30): T[] {
  const q = (rawQuery || '').trim()
  if (!q) return []
  const mapped = items.map((it) => ({ name: String(getName(it) ?? ''), aliases: [] as string[], __it: it }))
  const r = fuzzySearch(mapped, q, limit)
  const out: T[] = []
  const seen = new Set<any>()
  for (const x of [...r.exact, ...r.fuzzy, ...r.topSuggestions]) {
    if (!seen.has(x.__it)) { seen.add(x.__it); out.push(x.__it) }
  }
  return out
}
