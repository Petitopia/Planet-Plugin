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
  if (!q) return { exact: [], fuzzy: items.slice(0, limit), topSuggestions: [] }
  const exact: T[] = []
  const scored: { item: T; score: number }[] = []
  for (const item of items) {
    const nameLower = item.name.toLowerCase()
    if (nameLower === q || nameLower === canonical) { exact.push(item); continue }
    let bestScore = -1
    if (nameLower.startsWith(q) || nameLower.startsWith(canonical)) bestScore = 90
    else if (nameLower.includes(q) || nameLower.includes(canonical)) bestScore = 75
    else if (q.length >= 2) {
      const dist = Math.min(levenshtein(q, nameLower), levenshtein(canonical, nameLower))
      const maxLen = Math.max(q.length, nameLower.length, 1)
      const sim = Math.round((1 - dist / maxLen) * 100)
      if (dist <= 1 && sim >= 60 && nameLower[0] === (q[0] || '')) bestScore = 50
    }
    if (bestScore > 0) scored.push({ item, score: bestScore })
  }
  scored.sort((a, b) => b.score - a.score)
  const fuzzy = scored.slice(0, limit).map(x => x.item)
  const topSuggestions: T[] = []
  for (const x of [...exact, ...fuzzy]) { if (!topSuggestions.includes(x)) topSuggestions.push(x); if (topSuggestions.length >= 3) break }
  return { exact, fuzzy, topSuggestions }
}

export function fuzzyFilter<T>(items: T[], rawQuery: string, getName: (t: T) => string, limit = 30): T[] {
  const q = (rawQuery || '').trim()
  if (!q) return []
  const mapped = items.map((it) => ({ name: String(getName(it) ?? ''), aliases: [] as string[], __it: it }))
  const r = fuzzySearch(mapped, q, limit)
  const out: T[] = []
  const seen = new Set<any>()
  const src = r.exact.length ? r.exact : r.fuzzy
  for (const x of src) {
    if (!seen.has(x.__it)) { seen.add(x.__it); out.push(x.__it) }
  }
  return out
}
