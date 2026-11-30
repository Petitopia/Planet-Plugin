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
            title: '花卉杂交计算',
            desc: '查询双花杂交组合产出、地块布局与前置条件（概率仅做定性描述）',
            commands: ['杂交', '杂交 <花A> <花B>'],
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
        const q = raw.replace(/^杂交\s*/, '').trim();
        const terms = q
            .split(/[\s+,，、]+/)
            .map(t => resolveAlias(t).toLowerCase())
            .filter(Boolean);
        const res = await getAllCrossbreed();
        const flowers = (res.data || []).filter(r => r.ruleType === 'flower');
        let matched = flowers;
        if (terms.length > 0) {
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
            await this.reply(`未找到包含「${q}」的花卉杂交组合。当前已收录：${flowers.map(f => f.name).join('、')}`);
            return true;
        }
        const fallback = [
            '【星布谷地花卉杂交参考】',
            ...matched.map(m => `▸ ${m.name}\n  母本：${m.inputs.join(' + ')}\n  可能产出：${m.outputs.join(' / ')}\n  布局：${m.layout}\n  前置：${m.precondition}\n  说明：${m.probNote}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'FLOWER CROSSBREED',
            title: q ? `花卉杂交 · ${q}` : '花卉杂交规则总览',
            subtitle: '三测花卉杂交汇总 · 概率仅给定性说明，不编造百分比',
            sourceLabel: res.meta.sourceName,
            sections: matched.map(m => ({
                title: m.name,
                badge: '杂交',
                badgeType: 'mint',
                rows: [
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