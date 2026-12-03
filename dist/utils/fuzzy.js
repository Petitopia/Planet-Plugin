import settings from '../lib/settings.js';
export function buildAliasMap() {
    const raw = settings.getConfig('alias') || {};
    const map = new Map();
    for (const [canonical, aliases] of Object.entries(raw)) {
        map.set(canonical.toLowerCase(), canonical);
        if (Array.isArray(aliases)) {
            for (const a of aliases) {
                if (typeof a === 'string' && a.trim()) {
                    map.set(a.trim().toLowerCase(), canonical);
                }
            }
        }
    }
    return map;
}
export function resolveAlias(query) {
    const q = (query || '').trim();
    if (!q)
        return '';
    const map = buildAliasMap();
    return map.get(q.toLowerCase()) || q;
}
function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    if (m === 0)
        return n;
    if (n === 0)
        return m;
    const dp = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
        let prev = dp[0];
        dp[0] = i;
        for (let j = 1; j <= n; j++) {
            const tmp = dp[j];
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
            prev = tmp;
        }
    }
    return dp[n];
}
export function fuzzySearch(items, rawQuery, limit = 10) {
    const q = (rawQuery || '').trim().toLowerCase();
    const canonical = resolveAlias(rawQuery).toLowerCase();
    if (!q) {
        return { exact: [], fuzzy: items.slice(0, limit), topSuggestions: [] };
    }
    const exact = [];
    const scored = [];
    for (const item of items) {
        const nameLower = item.name.toLowerCase();
        const aliasesLower = (item.aliases || []).map(a => a.toLowerCase());
        if (nameLower === q ||
            nameLower === canonical ||
            aliasesLower.includes(q) ||
            aliasesLower.includes(canonical)) {
            exact.push(item);
            continue;
        }
        let bestScore = -1;
        if (nameLower.includes(q) || nameLower.includes(canonical)) {
            bestScore = nameLower.startsWith(q) || nameLower.startsWith(canonical) ? 90 : 75;
        }
        else if (aliasesLower.some(a => a.includes(q) || a.includes(canonical))) {
            bestScore = 70;
        }
        else {
            const dist = Math.min(levenshtein(q, nameLower), levenshtein(canonical, nameLower));
            const maxLen = Math.max(q.length, nameLower.length, 1);
            const sim = Math.round((1 - dist / maxLen) * 60);
            if (sim >= 20 || dist <= 2) {
                bestScore = Math.max(sim, 15);
            }
        }
        if (bestScore > 0) {
            scored.push({ item, score: bestScore });
        }
    }
    scored.sort((a, b) => b.score - a.score);
    const fuzzy = scored.slice(0, limit).map(s => s.item);
    if (exact.length === 0 && fuzzy.length === 0) {
        const fallback = items
            .map(item => ({
            item,
            dist: levenshtein(canonical, item.name.toLowerCase()),
        }))
            .sort((a, b) => a.dist - b.dist)
            .slice(0, 3)
            .map(x => x.item);
        return { exact: [], fuzzy: [], topSuggestions: fallback };
    }
    const topSuggestions = (fuzzy.length > 0 ? fuzzy : items).slice(0, 3);
    return { exact, fuzzy, topSuggestions };
}
export function fuzzyFilter(items, rawQuery, getName, limit = 30) {
    const q = (rawQuery || '').trim();
    if (!q)
        return [];
    const mapped = items.map((it) => ({ name: String(getName(it) ?? ''), aliases: [], __it: it }));
    const r = fuzzySearch(mapped, q, limit);
    const out = [];
    const seen = new Set();
    for (const x of [...r.exact, ...r.fuzzy, ...r.topSuggestions]) {
        if (!seen.has(x.__it)) {
            seen.add(x.__it);
            out.push(x.__it);
        }
    }
    return out;
}
//# sourceMappingURL=fuzzy.js.map