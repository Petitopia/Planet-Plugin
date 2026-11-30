import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getAllCrossbreed } from '../model/catalog.js';
import { resolveAlias } from '../utils/fuzzy.js';
registerHelpModule({
    id: 'crossbreed',
    title: '杂交与变异',
    icon: '🌸',
    priority: 70,
    items: [
        {
            title: '花朵杂交反查',
            desc: '输入目标花朵/色系（如金边大丽花、金色花、月相玫瑰），反查需要哪些母本杂交得出（亦支持双母本正查）',
            commands: ['杂交', '杂交 <目标花名>', '杂交 <花A> <花B>'],
        },
        {
            title: '作物变异指南',
            desc: '查看超肥 / 奇异 / 梦幻果王触发条件与九宫格培育建议',
            commands: ['变异'],
        },
    ],
});
export class Crossbreed extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Crossbreed',
            dsc: '星布谷地花卉杂交与作物变异',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'crossbreed', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*杂交(?:\\s+(.+))?$`,
                    fnc: 'queryCrossbreed',
                },
                {
                    reg: `${rulePrefix}\\s*变异$`,
                    fnc: 'queryMutation',
                },
            ],
        });
    }
    async queryCrossbreed() {
        const raw = this.parseMsgPrefix();
        const q = raw.replace(/^杂交(?:\s+反查)?\s*/, '').trim();
        const terms = q
            .split(/[\s+,，、]+/)
            .map(t => resolveAlias(t).toLowerCase())
            .filter(Boolean);
        const res = await getAllCrossbreed();
        const flowers = (res.data || []).filter(r => r.ruleType === 'flower');
        let matched = flowers;
        let isReverse = false;
        if (terms.length === 1) {
            const t = terms[0];
            const reverseHits = flowers.filter(rule => {
                const outHay = `${rule.outputs.join(' ')} ${rule.name} ${rule.aliases.join(' ')}`.toLowerCase();
                return outHay.includes(t);
            });
            if (reverseHits.length > 0) {
                matched = reverseHits;
                isReverse = true;
            }
            else {
                matched = flowers.filter(rule => rule.inputs.some(inp => inp.toLowerCase().includes(t)));
            }
        }
        else if (terms.length > 1) {
            matched = flowers.filter(rule => {
                const hay = `${rule.name} ${rule.aliases.join(' ')} ${rule.inputs.join(' ')} ${rule.outputs.join(' ')}`.toLowerCase();
                return terms.every(t => hay.includes(t));
            });
            if (!matched.length) {
                matched = flowers.filter(rule => {
                    const hay = `${rule.name} ${rule.aliases.join(' ')} ${rule.inputs.join(' ')} ${rule.outputs.join(' ')}`.toLowerCase();
                    return terms.some(t => hay.includes(t));
                });
            }
        }
        if (!matched.length) {
            await this.reply(`未找到与「${q}」相关的花卉杂交配方。当前已收录：${flowers.map(f => `${f.name}(产出:${f.outputs.join('/')})`).join('、')}`);
            return true;
        }
        const fallback = [
            isReverse ? `【花朵杂交反查 · ${q}】` : '【星布谷地花卉杂交参考】',
            ...matched.map(m => `▸ ${m.name}\n  目标产出：${m.outputs.join(' / ')}\n  所需母本：${m.inputs.join(' + ')}\n  布局：${m.layout}\n  前置：${m.precondition}\n  说明：${m.probNote}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'FLOWER CROSSBREED',
            title: q ? (isReverse ? `花朵杂交反查 · ${q}` : `花卉杂交 · ${q}`) : '花卉杂交规则总览',
            subtitle: '支持输入目标花名反查母本配方（如 p杂交 金色花），也支持双母本正查',
            sourceLabel: res.meta.sourceName,
            sections: matched.map(m => ({
                title: m.name,
                badge: isReverse ? '反查' : '杂交',
                badgeType: isReverse ? 'gold' : 'mint',
                rows: isReverse
                    ? [
                        { label: '目标产出', value: m.outputs.join(' / ') },
                        { label: '所需母本', value: m.inputs.join(' + ') },
                        { label: '地块布局', value: m.layout },
                        { label: '前置条件', value: m.precondition },
                        { label: '概率说明', value: m.probNote },
                    ]
                    : [
                        { label: '投入母本', value: m.inputs.join(' + ') },
                        { label: '可能产出', value: m.outputs.join(' / ') },
                        { label: '地块布局', value: m.layout },
                        { label: '前置条件', value: m.precondition },
                        { label: '概率说明', value: m.probNote },
                    ],
            })),
        }, fallback);
    }
    async queryMutation() {
        const res = await getAllCrossbreed();
        const mutations = (res.data || []).filter(r => r.ruleType === 'mutation');
        if (!mutations.length) {
            await this.reply('暂无作物变异规则数据。');
            return true;
        }
        const fallback = [
            '【作物变异培育指南（超肥 / 奇异 / 梦幻果王）】',
            ...mutations.map(m => `▸ ${m.name}\n  适用：${m.inputs.join('、')}\n  产出：${m.outputs.join(' / ')}\n  布局：${m.layout}\n  前置：${m.precondition}\n  说明：${m.probNote}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'CROP MUTATION',
            title: '作物变异条件与培育建议',
            subtitle: '超肥 / 奇异 / 梦幻果王触发条件汇总',
            sourceLabel: res.meta.sourceName,
            sections: mutations.map(m => ({
                title: m.name,
                badge: '变异',
                badgeType: 'gold',
                rows: [
                    { label: '适用作物', value: m.inputs.join('、') },
                    { label: '变异产出', value: m.outputs.join(' / ') },
                    { label: '种植布局', value: m.layout },
                    { label: '前置条件', value: m.precondition },
                    { label: '触发说明', value: m.probNote },
                ],
            })),
        }, fallback);
    }
}
//# sourceMappingURL=crossbreed.js.map