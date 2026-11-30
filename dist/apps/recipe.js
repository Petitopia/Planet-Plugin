import _ from 'lodash';
import { PlanetButtons, appendButtons } from '../lib/buttons.js';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { RECIPE_EFFECTS, searchRecipes } from '../model/catalog.js';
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
            title: '按效果选择菜谱',
            desc: `直接选择增益效果筛选料理（${RECIPE_EFFECTS.join(' / ')}）`,
            commands: ['菜谱 效果', '菜谱 效果 <编号或效果名>'],
        },
        {
            title: '食材/厨具反查',
            desc: '反查含指定食材或指定厨具（煮锅/榨汁机/烤箱）的全部料理',
            commands: ['菜谱 食材 <食材名>', '菜谱 <厨具>'],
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
                    reg: `${rulePrefix}\\s*菜谱\\s+效果(?:列表)?$`,
                    fnc: 'showEffectOptions',
                },
                {
                    reg: `${rulePrefix}\\s*菜谱(?:\\s+(.*))?$`,
                    fnc: 'queryRecipe',
                },
            ],
        });
    }
    buildEffectButtons() {
        return new PlanetButtons(this.e).quickActions(RECIPE_EFFECTS.map(eff => ({
            text: eff,
            command: `菜谱 效果 ${eff}`,
        })));
    }
    async showEffectOptions() {
        const lines = [
            '【菜谱增益效果选项】请选择要筛选的效果：',
            ...RECIPE_EFFECTS.map((eff, idx) => `${idx + 1}. ${eff}（发送：p菜谱 效果 ${idx + 1} 或 p菜谱 ${eff}）`),
        ];
        await this.reply(appendButtons(lines.join('\n'), this.buildEffectButtons()));
        return true;
    }
    async queryRecipe() {
        const raw = this.parseMsgPrefix();
        const query = raw.replace(/^菜谱\s*/, '').trim();
        const res = await searchRecipes(query);
        if (res.matches.length === 0) {
            const sug = res.suggestions.map(s => s.name).join('、');
            await this.reply(`未找到与「${query}」匹配的菜谱。\n最相近候选：${sug || '暂无'}\n可选效果：${RECIPE_EFFECTS.map((e, i) => `${i + 1}.${e}`).join(' ')}\n用法提示：p菜谱 食材 竹笋 / p菜谱 效果 1 / p菜谱 煮锅`);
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
        const effectOptionsTip = `可选效果：${RECIPE_EFFECTS.map((e, i) => `${i + 1}.${e}`).join(' / ')}`;
        const subtitle = query
            ? `${modeLabel}：「${query}」命中 ${res.matches.length} 道`
            : `当前展示前 ${list.length} 道代表菜谱 · ${effectOptionsTip}`;
        const fallback = [
            `【${modeLabel}】${subtitle}`,
            ...list.map(r => {
                const slots = r.slots.map(s => `[${s.quality}]${(s.anyOf || [s.type]).join('/')}`).join(' + ');
                const effs = r.effects.map(e => `${e.name}(${e.tier}): ${e.desc}`).join('；');
                const tag = r.verified === 'unverified' ? '（待公测核对）' : '';
                return `▸ ${r.name}${tag} [${r.category} / Lv.${r.level} / ${r.cooker} / 体力+${r.stamina}]\n  食材：${slots}\n  效果：${effs}\n  来源：${r.source}`;
            }),
            ...(res.mode === 'all' ? [`\n${effectOptionsTip}（发送 p菜谱 效果 <编号> 快速筛选）`] : []),
        ].join('\n');
        const buttons = res.mode === 'all' || res.mode === 'effect' ? this.buildEffectButtons() : undefined;
        return this.replyRender('recipe/index.html', {
            title: `星布谷地菜谱 · ${modeLabel}`,
            subtitle,
            recipes: list,
            effectOptions: [...RECIPE_EFFECTS],
            sourceLabel: res.meta.note || res.meta.sourceName,
            isMock: res.meta.isMock,
        }, fallback, buttons);
    }
}
//# sourceMappingURL=recipe.js.map