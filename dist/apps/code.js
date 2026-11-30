import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getAllCodes } from '../model/catalog.js';
registerHelpModule({
    id: 'code',
    title: '兑换码库',
    icon: '🎁',
    priority: 75,
    items: [
        {
            title: '查询有效兑换码',
            desc: '列出当前有效官方兑换码、奖励内容、来源及有效期（自动隐藏过期码）',
            commands: ['兑换码', 'code'],
        },
    ],
});
export class Code extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Code',
            dsc: '星布谷地兑换码查询',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'code', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(兑换码|code)$`,
                    fnc: 'queryCodes',
                },
            ],
        });
    }
    async queryCodes() {
        const res = await getAllCodes();
        const todayStr = new Date().toISOString().slice(0, 10);
        const active = (res.data || []).filter(c => c.origin && c.status === 'active' && (!c.validUntil || c.validUntil >= todayStr));
        if (!active.length) {
            await this.reply('当前暂无生效中的官方兑换码。');
            return true;
        }
        const fallback = [
            `【星布谷地有效兑换码】（${res.meta.note || res.meta.sourceName}）`,
            ...active.map(c => `▸ ${c.code}\n  奖励：${c.reward}\n  来源：${c.origin} | 有效期至：${c.validUntil}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'REDEEM CODES',
            title: '星布谷地官方兑换码',
            subtitle: '仅收录明确官方来源的兑换码 · 过期自动隐藏',
            sourceLabel: res.meta.sourceName,
            isMock: res.meta.isMock,
            sections: active.map(c => ({
                title: c.code,
                badge: `有效至 ${c.validUntil}`,
                badgeType: 'mint',
                rows: [
                    { label: '奖励内容', value: c.reward },
                    { label: '来源说明', value: c.origin },
                ],
            })),
        }, fallback);
    }
}
//# sourceMappingURL=code.js.map