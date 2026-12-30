import _ from 'lodash';
import { fuzzyFilter, resolveAlias } from '../utils/fuzzy.js';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getCatalog, getCreatures, getFlowers, getRecipes, getCrops, getImg } from '../lib/planetData.js';
registerHelpModule({
    id: 'codex',
    title: '星谷图鉴',
    icon: '📘',
    priority: 20,
    items: [{ title: '图鉴详情', desc: '查看任一图鉴条目的详细资料图（物品/生物/花卉/菜谱/作物）', commands: ['图鉴 <名称>'] }],
});
const WARN_BANNER = { kind: 'warn', text: '数据来源于星布谷地三测，具体请以公测正式内容为准。' };
const TAG_FACT_LABELS = new Set([
    '颜色', '材质', '风格', '细分类型', '发型类型', '所属套装', '所属套组',
    '用途', '作物类别', '作物品种', '食材标签', '区域标签', '习性标签',
    '地区', '出没地', '活跃季节', '出没时间', '活跃天气', '生物类型',
    '菜肴类型', '厨具', '原始品质',
]);
const splitTokens = (val) => String(val ?? '')
    .split(/[、,，/·\n\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
function collectTags(kind, item, cropKind) {
    const tags = new Set();
    const add = (val) => {
        for (const t of splitTokens(val))
            tags.add(t);
    };
    if (kind === 'catalog') {
        add(item.category);
        add(item.subcategory);
        add(item.quality);
        for (const t of (item.details?.tags || []))
            add(t);
        for (const t of (item.details?.types || []))
            add(t);
        for (const f of (item.details?.facts || [])) {
            if (TAG_FACT_LABELS.has(f?.label))
                add(f.value);
        }
    }
    else if (kind === 'creature') {
        add(item.subcategory);
        add(item.quality);
        add(item.region);
        add(item.habitat);
        add(item.season);
        add(item.time);
        add(item.weather);
        add(item.creatureType);
        if (item.facts && typeof item.facts === 'object') {
            for (const [label, val] of Object.entries(item.facts)) {
                if (TAG_FACT_LABELS.has(label))
                    add(val);
            }
        }
    }
    else if (kind === 'flower') {
        add('花卉');
        add(item.family);
        add(gradeName(item.grade));
        add(item.area);
        for (const c of (item.colors || []))
            add(c);
    }
    else if (kind === 'recipe') {
        add('菜谱');
        add(item.category);
        add(item.cooker);
        add(item.type);
        add(item.cuisine);
        add(gradeName(item.quality));
        for (const t of (item.tags || []))
            add(t);
    }
    else if (kind === 'crop') {
        add('作物');
        add(cropKind);
        add(item.variant);
        add(item.quality);
    }
    return [...tags];
}
function findExactEntry(q) {
    const ql = q.toLowerCase();
    const canonical = resolveAlias(q).toLowerCase();
    const matchExact = (arr, nameKey = 'name') => arr.find((i) => {
        const nl = String(i[nameKey] || '').toLowerCase();
        return nl === ql || nl === canonical;
    });
    const cat = matchExact(getCatalog().items);
    if (cat)
        return { kind: 'catalog', item: cat };
    const cre = matchExact(getCreatures());
    if (cre)
        return { kind: 'creature', item: cre };
    const fl = matchExact(getFlowers().flowers);
    if (fl)
        return { kind: 'flower', item: fl };
    const rec = matchExact(getRecipes());
    if (rec)
        return { kind: 'recipe', item: rec };
    for (const k of getCrops().crops) {
        const v = matchExact(k.varieties || []);
        if (v)
            return { kind: 'crop', item: v, cropKind: k.kind };
    }
    return null;
}
function findFuzzyEntries(q) {
    const ql = q.toLowerCase();
    const canonical = resolveAlias(q).toLowerCase();
    const nameEntries = [];
    const exactTagEntries = [];
    const partialTagEntries = [];
    const seen = new Set();
    const addEntry = (target, kind, item, meta, color, cropKind) => {
        const key = `${kind}:${item.name}`;
        if (seen.has(key))
            return;
        seen.add(key);
        target.push({ kind, item, cropKind, meta, color });
    };
    const catalogItems = getCatalog().items;
    const creatures = getCreatures();
    const flowers = getFlowers().flowers;
    const recipes = getRecipes();
    const crops = getCrops().crops;
    for (const i of fuzzyFilter(catalogItems, q, (i) => i.name || '', 500)) {
        addEntry(nameEntries, 'catalog', i, i.subcategory || i.category || '', gradeColor(i.quality, 'SABC'));
    }
    for (const i of fuzzyFilter(creatures, q, (i) => i.name || '', 200)) {
        addEntry(nameEntries, 'creature', i, i.subcategory || '生物', gradeColor(i.quality, 'SAB'));
    }
    for (const i of fuzzyFilter(flowers, q, (i) => i.name || '', 200)) {
        addEntry(nameEntries, 'flower', i, i.family ? `花卉 · ${i.family}` : '花卉', gradeColor(i.grade, 'SABC'));
    }
    for (const i of fuzzyFilter(recipes, q, (i) => i.name || '', 200)) {
        addEntry(nameEntries, 'recipe', i, i.category ? `菜谱 · ${i.category}` : '菜谱', gradeColor(i.quality, 'SAB'));
    }
    for (const k of crops) {
        for (const i of fuzzyFilter(k.varieties || [], q, (i) => i.name || '', 200)) {
            addEntry(nameEntries, 'crop', i, k.kind ? `作物 · ${k.kind}` : '作物', gradeColor(i.quality, 'SABC'), k.kind);
        }
    }
    const scanTags = (kind, item, meta, color, cropKind) => {
        const key = `${kind}:${item.name}`;
        if (seen.has(key))
            return;
        const tags = collectTags(kind, item, cropKind);
        let matched = 0;
        for (const t of tags) {
            const tl = t.toLowerCase();
            if (tl === ql || tl === canonical) {
                matched = 2;
                break;
            }
            if (matched < 1 && (tl.includes(ql) || tl.includes(canonical)))
                matched = 1;
        }
        if (matched === 2)
            addEntry(exactTagEntries, kind, item, meta, color, cropKind);
        else if (matched === 1)
            addEntry(partialTagEntries, kind, item, meta, color, cropKind);
    };
    for (const i of catalogItems)
        scanTags('catalog', i, i.subcategory || i.category || '', gradeColor(i.quality, 'SABC'));
    for (const i of creatures)
        scanTags('creature', i, i.subcategory || '生物', gradeColor(i.quality, 'SAB'));
    for (const i of flowers)
        scanTags('flower', i, i.family ? `花卉 · ${i.family}` : '花卉', gradeColor(i.grade, 'SABC'));
    for (const i of recipes)
        scanTags('recipe', i, i.category ? `菜谱 · ${i.category}` : '菜谱', gradeColor(i.quality, 'SAB'));
    for (const k of crops) {
        for (const i of (k.varieties || []))
            scanTags('crop', i, k.kind ? `作物 · ${k.kind}` : '作物', gradeColor(i.quality, 'SABC'), k.kind);
    }
    return [...nameEntries, ...exactTagEntries, ...partialTagEntries];
}
function gradeColor(q, mode = 'SABC') {
    if (q == null || q === '')
        return '#fff7e6';
    const s = String(q).trim();
    const GOLD = '#ffd24a', PURPLE = '#c8a6ff', BLUE = '#5ea0ff', WHITE = '#ffffff', RAINBOW = '#ff8adf';
    if (s === 'S' || s === '金色' || s === '金')
        return GOLD;
    if (s === 'A' || s === '紫色' || s === '紫')
        return PURPLE;
    if (s === 'B' || s === '蓝色' || s === '蓝')
        return mode === 'SABC' ? BLUE : WHITE;
    if (s === 'C' || s === '白色' || s === '白')
        return WHITE;
    if (s === '幻彩')
        return RAINBOW;
    return '#fff7e6';
}
const gradeName = (q) => (q === 'S' ? '金色' : q === 'A' ? '紫色' : q === 'B' ? '蓝色' : q === 'C' ? '白色' : (q || '-'));
export class Codex extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Codex', dsc: '星谷图鉴详情', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'codex', 55),
            rule: [{ reg: `${rulePrefix}\\s*(?:图鉴|物品|生物|服装)\\s+(.+)$`, fnc: 'detail' }],
        });
    }
    async detail() {
        const raw = this.parseMsgPrefix();
        const m = /^(图鉴|物品|生物|服装)\s+(.+)$/.exec(raw);
        const verb = m?.[1] || '图鉴';
        const rawArg = (m?.[2] || '').trim();
        if (!rawArg)
            return true;
        let found = findExactEntry(rawArg);
        let q = rawArg;
        let pageNo = 1;
        if (!found) {
            const pm = /^(.+?)\s+(\d+)$/.exec(rawArg);
            if (pm) {
                q = pm[1].trim();
                pageNo = Number(pm[2]);
                found = findExactEntry(q);
            }
        }
        if (!found) {
            const entries = findFuzzyEntries(q);
            if (!entries.length) {
                await this.reply(`图鉴未找到「${q}」。可发送对应列表指令（如 p海洋生物列表）浏览。`);
                return true;
            }
            if (entries.length === 1) {
                found = entries[0];
            }
            else {
                const listRows = entries.map((e) => ({ name: e.item.name, img: getImg(e.item.name), meta: e.meta, color: e.color }));
                return this.replyPaged(`图鉴搜索 · ${q}`, listRows, {
                    cols: 6, page: 100, pageNo, firstOnly: true, cmd: `${verb} ${q}`, banner: WARN_BANNER, enTitle: 'PLANET CODEX',
                });
            }
        }
        const { kind, item } = found;
        let rows = [];
        const desc = item.description || item.desc || '';
        let subtitle = '';
        if (kind === 'catalog') {
            subtitle = `${item.category} · ${item.subcategory || ''}`;
            rows = [{ label: '分类', value: item.category }, { label: '子类', value: item.subcategory || '-' }, { label: '品质', value: gradeName(item.quality) }];
            const facts = item.details?.facts || [];
            facts.slice(0, 8).forEach((f) => { if (!['原始品质'].includes(f.label))
                rows.push({ label: f.label, value: f.value }); });
        }
        else if (kind === 'creature') {
            subtitle = `${item.subcategory} · ${gradeName(item.quality)}`;
            rows = [{ label: '地区', value: item.region || '-' }, { label: '出没地', value: item.habitat || '-' }, { label: '季节', value: item.season || '-' }, { label: '时间', value: item.time || '-' }, { label: '天气', value: item.weather || '-' }, { label: '品质', value: gradeName(item.quality) }];
        }
        else if (kind === 'flower') {
            subtitle = `${item.family} · ${gradeName(item.grade)}`;
            rows = [{ label: '花种', value: item.family }, { label: '颜色', value: (item.colors || []).join('、') }, { label: '品质', value: gradeName(item.grade) }, { label: '产地', value: item.area || '-' }];
        }
        else if (kind === 'recipe') {
            subtitle = `${item.category} · ${item.cooker || ''}`;
            rows = [{ label: '分类', value: item.category }, { label: '烹饪', value: item.cooker || '-' }, { label: '体力', value: item.stamina ?? '-' }, ...(item.buff ? [{ label: '效果', value: `${item.buff.name}${item.buff.tier || ''}` }] : [])];
        }
        else if (kind === 'crop') {
            subtitle = `${found.cropKind} · ${item.variant || ''}`;
            rows = [{ label: '作物', value: found.cropKind }, { label: '品种', value: item.variant || '-' }, { label: '品质', value: gradeName(item.quality) }];
        }
        const fallback = [`【${item.name}】`, subtitle, ...rows.map((r) => `${r.label}：${r.value}`), desc ? '\n' + desc : ''].join('\n');
        return this.replyRender('detail/index.html', {
            enTitle: 'CODEX', title: item.name, subtitle, sourceLabel: '合并数据源 · 本机图鉴', titleColor: gradeColor(item.quality || item.grade, (kind === 'creature' || kind === 'recipe') ? 'SAB' : 'SABC'),
            img: getImg(item.name), rows, desc,
        }, fallback);
    }
}
//# sourceMappingURL=codex.js.map