import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getRecipes, getImg } from '../lib/planetData.js';
registerHelpModule({
    id: 'codex',
    title: '星谷图鉴',
    icon: '📘',
    priority: 20,
    items: [{ title: '菜谱图鉴', desc: '菜谱详情与食材反查；菜谱列表查看全部菜谱', commands: ['菜谱 <菜名>', '菜谱 <食材名>', '菜谱列表'] }],
});
const rGradeName = (q) => (q === 'S' ? '金色' : q === 'A' ? '紫色' : q === 'B' ? '白色' : q === 'C' ? '白色' : (q || '-'));
export class Recipe extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Recipe', dsc: '菜谱详情与食材反查', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'recipe', 56),
            rule: [
                { reg: `${rulePrefix}\\s*菜谱\\s+(.+)$`, fnc: 'query' },
                { reg: `${rulePrefix}\\s*菜谱$`, fnc: 'hint' },
            ],
        });
    }
    async hint() {
        const all = getRecipes();
        await this.reply(`共收录 ${all.length} 道菜谱。用法：\np菜谱 <菜名> 查看详情\np菜谱 <食材名> 反查菜谱\n或发送「p菜谱列表」查看全部。`);
        return true;
    }
    async query() {
        const raw = this.parseMsgPrefix();
        const m = /^菜谱\s+(.+)$/.exec(raw);
        const q = (m?.[1] || '').trim();
        if (!q)
            return this.hint();
        const all = getRecipes();
        const byName = all.find((r) => r.name === q) || all.find((r) => r.name.includes(q));
        if (byName) {
            const rows = [
                { label: '分类', value: byName.category || '-' },
                { label: '烹饪', value: byName.cooker || '-' },
                { label: '体力', value: byName.stamina ?? '-' },
                { label: '力量', value: byName.strength ?? '-' },
                { label: '品质', value: rGradeName(byName.quality), grade: byName.quality },
                ...(byName.buff ? [{ label: '效果', value: `${byName.buff.name}${byName.buff.tier || ''}` }] : []),
                ...(byName.cuisine ? [{ label: '风味', value: byName.cuisine }] : []),
            ];
            const ing = (byName.ingredients || []).map((i) => ({ name: (i.names || []).join('/'), meta: rGradeName(i.quality) }));
            const fb = [`【菜谱 · ${byName.name}】`, ...rows.map((r) => `${r.label}：${r.value}`), byName.description ? '\n' + byName.description : '', ing.length ? '\n食材：' + ing.map((x) => x.name).join('、') : ''].join('\n');
            return this.replyRender('detail/index.html', {
                enTitle: 'RECIPE', title: byName.name, subtitle: `${byName.category || ''} · ${byName.cooker || ''}`,
                sourceLabel: '合并数据源 · 本机图鉴', img: getImg(byName.name), rows, desc: byName.description || '',
                groups: ing.length ? [{ label: '所需食材', count: ing.length, items: ing }] : [],
            }, fb);
        }
        const hits = all.filter((r) => (r.ingredients || []).some((i) => (i.names || []).join('').includes(q)) || `${r.name}`.includes(q));
        if (!hits.length) {
            await this.reply(`菜谱未找到「${q}」（按菜名或食材均无匹配）。`);
            return true;
        }
        const items = hits.map((r) => ({ name: r.name, meta: `${r.category || ''} · 体力${r.stamina ?? '-'}` }));
        const fb = [`【含「${q}」的菜谱】共 ${items.length} 道`, ...items.slice(0, 50).map((x, i) => `${i + 1}. ${x.name}（${x.meta}）`)].join('\n');
        return this.replyRender('detail/index.html', {
            enTitle: 'RECIPE SEARCH', title: `含「${q}」的菜谱`, subtitle: `共 ${items.length} 道`, sourceLabel: '合并数据源',
            groups: [{ label: '匹配菜谱', count: items.length, items }],
        }, fb);
    }
}
//# sourceMappingURL=recipe.js.map