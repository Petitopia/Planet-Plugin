import { sourceManager } from '../lib/sources/manager.js';
import { fuzzySearch, resolveAlias } from '../utils/fuzzy.js';
const COOKERS = ['煮锅', '榨汁机', '烤箱'];
export const RECIPE_EFFECTS = ['钓鱼之力', '快速翻土', '大力敲伐', '大力播洒', '轻盈潜行'];
export async function getAllRecipes() {
    return sourceManager.queryMerged('recipes', adapter => adapter.getRecipes?.({}), r => r.name);
}
export async function searchRecipes(query) {
    const res = await getAllRecipes();
    const all = res.data || [];
    const raw = (query || '').trim();
    if (!raw) {
        return { mode: 'all', matches: all.slice(0, 8), suggestions: [], meta: res.meta };
    }
    if (raw.startsWith('食材 ') || raw.startsWith('食材:')) {
        const ing = resolveAlias(raw.replace(/^食材[\s:]+/, '')).toLowerCase();
        const matches = all.filter(r => r.slots.some(s => (s.anyOf || [s.type]).some(x => x.toLowerCase().includes(ing))));
        return {
            mode: 'ingredient',
            matches,
            suggestions: matches.length ? [] : all.slice(0, 3),
            meta: res.meta,
        };
    }
    if (raw.startsWith('效果 ') || raw.startsWith('效果:') || RECIPE_EFFECTS.some(e => raw.includes(e))) {
        let effRaw = raw.replace(/^效果[\s:]+/, '').trim();
        if (/^[1-9]\d*$/.test(effRaw)) {
            const idx = Number(effRaw) - 1;
            if (RECIPE_EFFECTS[idx]) {
                effRaw = RECIPE_EFFECTS[idx];
            }
        }
        const eff = effRaw.toLowerCase();
        const matches = all.filter(r => r.effects.some(e => e.name.toLowerCase().includes(eff) || e.desc.toLowerCase().includes(eff)));
        return {
            mode: 'effect',
            matches,
            suggestions: matches.length ? [] : all.slice(0, 3),
            meta: res.meta,
        };
    }
    const matchedCooker = COOKERS.find(c => raw.includes(c));
    if (matchedCooker) {
        const matches = all.filter(r => r.cooker === matchedCooker);
        return {
            mode: 'cooker',
            matches,
            suggestions: [],
            meta: res.meta,
        };
    }
    const { exact, fuzzy, topSuggestions } = fuzzySearch(all, raw, 8);
    const matches = exact.length ? exact : fuzzy;
    if (matches.length > 0) {
        return { mode: 'name', matches, suggestions: [], meta: res.meta };
    }
    const canonical = resolveAlias(raw).toLowerCase();
    const byIng = all.filter(r => r.slots.some(s => (s.anyOf || [s.type]).some(x => x.toLowerCase().includes(canonical))));
    if (byIng.length > 0) {
        return { mode: 'ingredient', matches: byIng, suggestions: [], meta: res.meta };
    }
    return { mode: 'name', matches: [], suggestions: topSuggestions, meta: res.meta };
}
export async function getAllItems() {
    return sourceManager.queryMerged('items', (adapter, ctx) => adapter.getItems?.(ctx), item => `${item.category}:${item.name}`);
}
export const ITEM_CATEGORIES = ['作物', '花卉', '树木', '鱼', '海洋生物', '昆虫', '家具', '礼物', '材料', '料理'];
export async function searchItems(query) {
    const res = await getAllItems();
    const all = res.data || [];
    const raw = (query || '').trim();
    if (!raw) {
        return { isCategory: true, categoryName: '全部图鉴预览', matches: all.slice(0, 12), suggestions: [], meta: res.meta };
    }
    const catAlias = {
        鱼类: '鱼',
        海洋: '海洋生物',
        海岸生物: '海洋生物',
        虫: '昆虫',
        菜肴: '料理',
    };
    const normalizedCat = catAlias[raw] || raw;
    if (ITEM_CATEGORIES.includes(normalizedCat)) {
        const matches = all.filter(i => i.category === normalizedCat);
        return { isCategory: true, categoryName: normalizedCat, matches, suggestions: [], meta: res.meta };
    }
    const parts = raw.split(/\s+/);
    if (parts.length >= 2 && ITEM_CATEGORIES.includes(catAlias[parts[0]] || parts[0])) {
        const targetCat = catAlias[parts[0]] || parts[0];
        const subQuery = parts.slice(1).join(' ');
        const subPool = all.filter(i => i.category === targetCat);
        const { exact, fuzzy, topSuggestions } = fuzzySearch(subPool, subQuery, 8);
        const matches = exact.length ? exact : fuzzy;
        return { isCategory: false, matches, suggestions: topSuggestions, meta: res.meta };
    }
    const { exact, fuzzy, topSuggestions } = fuzzySearch(all, raw, 8);
    const matches = exact.length ? exact : fuzzy;
    return {
        isCategory: false,
        matches,
        suggestions: matches.length ? [] : topSuggestions,
        meta: res.meta,
    };
}
export async function getAllNeighbors() {
    return sourceManager.queryFirst('neighbors', (adapter, ctx) => adapter.getNeighbors?.(ctx));
}
export function calcBirthdayCountdown(birthday, now = new Date()) {
    const match = /^(\d{2})-(\d{2})$/.exec((birthday || '').trim());
    if (!match)
        return { daysLeft: null, text: '生日未公开' };
    const m = Number(match[1]);
    const d = Number(match[2]);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let target = new Date(now.getFullYear(), m - 1, d);
    if (target < today) {
        target = new Date(now.getFullYear() + 1, m - 1, d);
    }
    const daysLeft = Math.round((target.getTime() - today.getTime()) / 86400000);
    if (daysLeft === 0)
        return { daysLeft: 0, text: '今天生日!' };
    return { daysLeft, text: `${daysLeft} 天后生日` };
}
export async function getAllIslands() {
    return sourceManager.queryFirst('islands', (adapter, ctx) => adapter.getIslands?.(ctx));
}
export async function planIslandRoute(materials) {
    const res = await getAllIslands();
    const all = res.data || [];
    const resolved = materials.map(m => resolveAlias(m)).filter(Boolean);
    const uniqueMap = new Map();
    const plan = resolved.map(mat => {
        const hit = all.filter(isl => isl.specialties.some(sp => sp.toLowerCase().includes(mat.toLowerCase()) || mat.toLowerCase().includes(sp.toLowerCase())));
        for (const isl of hit)
            uniqueMap.set(isl.id, isl);
        return { material: mat, islands: hit };
    });
    return {
        plan,
        uniqueIslands: [...uniqueMap.values()],
        meta: res.meta,
    };
}
export async function getAllCrossbreed() {
    return sourceManager.queryFirst('crossbreed', (adapter, ctx) => adapter.getCrossbreed?.(ctx));
}
export async function getAllGuides() {
    return sourceManager.queryFirst('guides', (adapter, ctx) => adapter.getGuides?.(ctx));
}
export async function getAllCodes() {
    return sourceManager.queryMerged('codes', (adapter, ctx) => adapter.getCodes?.(ctx), c => c.code.toUpperCase());
}
//# sourceMappingURL=catalog.js.map