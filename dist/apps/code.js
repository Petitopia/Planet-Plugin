import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getAllCodes } from '../model/catalog.js';
registerHelpModule({
    id: 'community',
    title: '星谷社区',
    icon: '🌌',
    priority: 40,
    items: [
        {
            title: '兑换码库',
            desc: '列出当前有效官方兑换码、奖励内容及有效期',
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
            '【星布谷地有效兑换码】',
            ...active.map(c => `▸ ${c.code}${c.server ? '【' + c.server + '】' : ''}\n  奖励：${c.reward}${c.validUntil ? ' | 有效期至：' + c.validUntil : ''}${c.note ? '\n  说明：' + c.note : ''}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'REDEEM CODES',
            title: '星布谷地官方兑换码',
            subtitle: '自动隐藏已过期兑换码',
            isMock: res.meta.isMock,
            sections: active.map(c => ({
                title: c.server ? `${c.code}【${c.server}】` : c.code,
                badge: c.server ? c.server : (c.validUntil ? `有效至 ${c.validUntil}` : '长期有效'),
                badgeType: 'mint',
                rows: [
                    { label: '奖励内容', value: c.reward },
                    ...(c.server ? [{ label: '服务器', value: c.server }] : []),
                    ...(c.note ? [{ label: '说明', value: c.note }] : []),
                ],
            })),
        }, fallback);
    }
}
//# sourceMappingURL=code.js.map