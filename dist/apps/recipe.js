import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { searchRecipes } from '../model/catalog.js';
registerHelpModule({
    id: 'recipe',
    title: '菜谱图鉴',
    icon: '🍳',
    priority: 10,
    items: [
        {
            title: '查询菜谱',
            desc: '按菜名/别名模糊查菜谱详情（含食材品质、厨具、体力与增益阶数）',
            commands: ['菜谱 <菜名>'],
        },
        {
            title: '食材/效果/厨具反查',
            desc: '反查含指定食材、增益效果或指定厨具（煮锅/榨汁机/烤箱）的全部料理',
            commands: ['菜谱 食材 <食材名>', '菜谱 效果 <效果名>', '菜谱 <厨具>'],
        },
    ],
});
export class Recipe extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Recipe',
            dsc: '星布谷地菜谱查询',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'recipe', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*菜谱(?:\\s+(.*))?$`,
                    fnc: 'queryRecipe',
                },
            ],
        });
    }
    async queryRecipe() {
        const raw = this.parseMsgPrefix();
        const query = raw.replace(/^菜谱\s*/, '').trim();
        const res = await searchRecipes(query);
        if (res.matches.length === 0) {
            const sug = res.suggestions.map(s => s.name).join('、');
            await this.reply(`未找到与「${query}」匹配的菜谱。\n最相近候选：${sug || '暂无'}\n用法提示：p菜谱 食材 竹笋 / p菜谱 钓鱼之力 / p菜谱 煮锅`);
            return true;
        }
        const list = res.matches.slice(0, 6);
        const modeLabelMap = {
            name: '菜名检索',
            ingredient: '食材反查',
            effect: '增益筛选',
            cooker: '厨具筛选',
            all: '菜谱总览',
        };
        const modeLabel = modeLabelMap[res.mode] || '菜谱查询';
        const subtitle = query
            ? `${modeLabel}：「${query}」命中 ${res.matches.length} 道`
            : `当前展示前 ${list.length} 道代表菜谱（共收录更多可精确检索）`;
        const fallback = [
            `【${modeLabel}】${subtitle}`,
            ...list.map(r => {
                const slots = r.slots.map(s => `[${s.quality}]${(s.anyOf || [s.type]).join('/')}`).join(' + ');
                const effs = r.effects.map(e => `${e.name}(${e.tier}): ${e.desc}`).join('；');
                const tag = r.verified === 'unverified' ? '（待公测核对）' : '';
                return `▸ ${r.name}${tag} [${r.category} / Lv.${r.level} / ${r.cooker} / 体力+${r.stamina}]\n  食材：${slots}\n  效果：${effs}\n  来源：${r.source}`;
            }),
        ].join('\n');
        return this.replyRender('recipe/index.html', {
            title: `星布谷地菜谱 · ${modeLabel}`,
            subtitle,
            recipes: list,
            sourceLabel: res.meta.note || res.meta.sourceName,
            isMock: res.meta.isMock,
        }, fallback);
    }
}
//# sourceMappingURL=recipe.js.map