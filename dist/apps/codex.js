import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { ITEM_CATEGORIES, searchItems } from '../model/catalog.js';
registerHelpModule({
    id: 'codex',
    title: '物品图鉴',
    icon: '📘',
    priority: 25,
    items: [
        {
            title: '按类别浏览图鉴',
            desc: `支持类别：${ITEM_CATEGORIES.join(' / ')}`,
            commands: ['图鉴 <类别>'],
        },
        {
            title: '查物品详情与出售建议',
            desc: '支持别名与「类别 物品名」消歧，输出获取方式、用途与留存提示',
            commands: ['图鉴 <物品名>', '物品 <物品名>'],
        },
    ],
});
export class Codex extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Codex',
            dsc: '星布谷地物品图鉴',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'codex', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(图鉴|物品)(?:\\s+(.*))?$`,
                    fnc: 'queryCodex',
                },
            ],
        });
    }
    async queryCodex() {
        const raw = this.parseMsgPrefix();
        const query = raw.replace(/^(图鉴|物品)\s*/, '').trim();
        const res = await searchItems(query);
        if (!res.matches.length) {
            const sug = res.suggestions.map(s => `${s.name}(${s.category})`).join('、');
            await this.reply(`未在图鉴中找到「${query}」。\n相近候选：${sug || '暂无'}\n支持类别：${ITEM_CATEGORIES.join(' / ')}`);
            return true;
        }
        const list = res.matches.slice(0, 8);
        const title = res.isCategory ? `图鉴分类 · ${res.categoryName}` : `物品图鉴 · ${query}`;
        const subtitle = `共命中 ${res.matches.length} 条${res.matches.length > 8 ? '（展示前 8 条）' : ''} · 若存在同名不同类可加「类别 物品名」消歧`;
        const fallback = [
            `【${title}】`,
            ...list.map(it => `▸ ${it.name} [${it.category} / ${it.quality}]${it.sizeRange ? ` 尺寸 ${it.sizeRange}` : ''}\n  获取：${it.obtain.place}（${it.obtain.time} / ${it.obtain.weather} / ${it.obtain.season}）\n  用途：${it.usage.join('、')}\n  建议：${it.sellPriority}\n  来源：${it.source}`),
        ].join('\n');
        return this.replyRender('codex/index.html', {
            title,
            subtitle,
            items: list,
            sourceLabel: res.meta.note || res.meta.sourceName,
            isMock: res.meta.isMock,
        }, fallback);
    }
}
//# sourceMappingURL=codex.js.map