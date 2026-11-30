import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { CODEX_CATEGORIES, searchUnifiedCodex } from '../model/catalog.js';
registerHelpModule({
    id: 'codex',
    title: '星谷图鉴',
    icon: '📘',
    priority: 20,
    items: [
        {
            title: '总图鉴统一检索',
            desc: '统一查询物品、生物、服装、菜谱、友邻、星屿、花朵杂交的详情与获取途径',
            commands: ['图鉴 <名称>', '图鉴 <类别>', '图鉴 <类别> <名称>'],
        },
    ],
});
export class Codex extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Codex',
            dsc: '星布谷地总图鉴（物品/生物/服装/菜谱/友邻/星屿/花朵杂交）',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'codex', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(图鉴|物品|生物|服装)(?:\\s+(.*))?$`,
                    fnc: 'queryCodex',
                },
            ],
        });
    }
    async queryCodex() {
        const raw = this.parseMsgPrefix();
        const prefixMatch = /^(图鉴|物品|生物|服装)\s*(.*)$/.exec(raw);
        const cmd = prefixMatch?.[1] || '图鉴';
        const arg = (prefixMatch?.[2] || '').trim();
        const query = cmd === '图鉴' ? arg : arg ? `${cmd} ${arg}` : cmd;
        const res = await searchUnifiedCodex(query);
        if (!res.entries.length) {
            const sug = res.suggestions.join('、');
            await this.reply(`未在星谷图鉴中找到「${query}」。\n相近候选：${sug || '暂无'}\n支持类别：${CODEX_CATEGORIES.join(' / ')}`);
            return true;
        }
        const list = res.entries.slice(0, 8);
        const title = res.isCategory ? `星谷图鉴 · ${res.categoryName}` : `星谷图鉴 · ${query}`;
        const subtitle = query
            ? `共命中 ${res.entries.length} 条${res.entries.length > 8 ? '（展示前 8 条）' : ''} · 支持「p图鉴 <类别> <名称>」消歧`
            : `支持类别：${CODEX_CATEGORIES.join(' / ')}`;
        const fallback = [
            `【${title}】`,
            ...list.map(en => `▸ ${en.name} [${en.kindLabel}]\n` +
                en.rows.map(r => `  ${r.label}：${r.value}`).join('\n')),
        ].join('\n');
        return this.replyRender('codex/index.html', {
            title,
            subtitle,
            entries: list,
            items: res.items,
            sourceLabel: res.meta.isMock ? 'Mock 演示数据' : '',
            isMock: res.meta.isMock,
        }, fallback);
    }
}
//# sourceMappingURL=codex.js.map