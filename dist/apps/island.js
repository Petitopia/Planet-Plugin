import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getIslandMaps } from '../lib/planetData.js';
const POS = [
    { x: 50, y: 10 }, { x: 80, y: 30 }, { x: 88, y: 60 }, { x: 68, y: 86 },
    { x: 42, y: 90 }, { x: 18, y: 78 }, { x: 10, y: 50 }, { x: 18, y: 22 },
    { x: 34, y: 30 }, { x: 70, y: 14 }, { x: 52, y: 52 }, { x: 80, y: 78 },
];
function decorate(region) {
    const islands = (region.islands || []).map((it, i) => ({ ...it, x: (POS[i] || { x: 50, y: 50 }).x, y: (POS[i] || { x: 50, y: 50 }).y }));
    return { ...region, islands, resourcesText: (region.resources || []).join('、') };
}
registerHelpModule({
    id: 'codex',
    title: '星谷图鉴',
    icon: '🏝️',
    priority: 23,
    items: [
        { title: '星屿图鉴', desc: '星屿列表展示三个区域的岛屿资源分布图；星屿 <岛屿名> 查看单岛详情与所在区域图', commands: ['星屿列表', '星屿 <岛屿名>'] },
        { title: '特产反查', desc: '按材料反查所在岛屿与区域图', commands: ['星屿特产 <材料名>'] },
    ],
});
export class Island extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Island', dsc: '星屿资源分布与特产反查', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'island', 63),
            rule: [
                { reg: `${rulePrefix}\\s*星屿列表$`, fnc: 'listRegions' },
                { reg: `${rulePrefix}\\s*星屿特产\\s+(.+)$`, fnc: 'bySpecialty' },
                { reg: `${rulePrefix}\\s*星屿\\s+(\\S+)$`, fnc: 'byIsland' },
            ],
        });
    }
    async renderIsland(regions, title, fallback) {
        return this.replyRender('islandmap/index.html', {
            enTitle: 'STARSEA', title, subtitle: `${regions.length} 个区域`, sourceLabel: '星布谷地攻略组数据',
            regions,
        }, fallback);
    }
    async listRegions() {
        const regions = getIslandMaps().map(decorate);
        if (!regions.length) {
            await this.reply('暂无星屿数据。');
            return true;
        }
        const fb = ['【星海旅行收集攻略】', ...regions.map((r) => `${r.name}：重点资源 ${r.resourcesText}`)].join('\n');
        return this.renderIsland(regions, '星海湾 · 全部区域', fb);
    }
    async byIsland() {
        const raw = this.parseMsgPrefix();
        const m = /^星屿\s+(\S+)$/.exec(raw);
        const q = (m?.[1] || '').trim();
        if (!q)
            return true;
        const regions = getIslandMaps();
        for (const r of regions) {
            const hit = (r.islands || []).find((it) => it.name === q) || (r.islands || []).find((it) => it.name.includes(q));
            if (hit) {
                const d = decorate(r);
                d.highlightNo = hit.no;
                const fb = [`【${r.name} · ${hit.name}】`, `编号：${hit.no}`, `特有生物：${hit.creature}`, `特产包含：${hit.specialty}`, `备注：${hit.note || '无'}`].join('\n');
                return this.renderIsland([d], `星屿 · ${hit.name}`, fb);
            }
        }
        await this.reply(`未找到岛屿「${q}」。可发送「p星屿列表」查看全部。`);
        return true;
    }
    async bySpecialty() {
        const raw = this.parseMsgPrefix();
        const m = /^星屿特产\s+(.+)$/.exec(raw);
        const q = (m?.[1] || '').trim();
        if (!q)
            return true;
        const regions = getIslandMaps();
        const matchedRegions = [];
        const lines = [];
        for (const r of regions) {
            const hits = (r.islands || []).filter((it) => `${it.specialty} ${it.note}`.includes(q));
            if (hits.length) {
                const d = decorate(r);
                d.highlightNo = hits[0].no;
                matchedRegions.push(d);
                hits.forEach((it) => lines.push(`${r.name} · ${it.no} ${it.name}（特产：${it.specialty}；${it.note || ''}）`));
            }
        }
        if (!matchedRegions.length) {
            await this.reply(`未找到含「${q}」的岛屿特产。`);
            return true;
        }
        const fb = [`【星屿特产反查：${q}】`, ...lines].join('\n');
        return this.renderIsland(matchedRegions, `星屿特产 · ${q}`, fb);
    }
}
//# sourceMappingURL=island.js.map