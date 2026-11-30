import _ from 'lodash';
import { formatShortTime, rulePrefix, TRADE_COMPLIANCE_TIP } from '../lib/common.js';
import { PlanetButtons } from '../lib/buttons.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
import { publishTrade } from '../model/community.js';
registerHelpModule({
    id: 'trade',
    title: '寄售与求购',
    icon: '🧺',
    priority: 40,
    items: [
        {
            title: '查看寄售/求购列表',
            desc: '查看当前玩家发布的寄售与求购信息',
            commands: ['寄售', '求购'],
        },
        {
            title: '发布寄售/求购',
            desc: '校验物品库命中后上架（支持别名匹配，附交易合规提示）',
            commands: ['寄售 发布 <物品名> <数量> [备注]', '求购 发布 <物品名> [价格参考]'],
            needBind: true,
        },
        {
            title: '关闭交易单',
            desc: '发布者本人或管理员关闭对应编号的寄售/求购记录',
            commands: ['寄售 完成 <编号>', '求购 完成 <编号>'],
            needBind: true,
        },
    ],
});
export class Trade extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Trade',
            dsc: '星布谷地寄售与求购桥接',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'trade', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(寄售|求购)\\s+发布\\s+(.+)$`,
                    fnc: 'publish',
                },
                {
                    reg: `${rulePrefix}\\s*(寄售|求购)\\s+(完成|关闭|删除)\\s+(\\S+)$`,
                    fnc: 'closeTrade',
                },
                {
                    reg: `${rulePrefix}\\s*(寄售|求购)$`,
                    fnc: 'listTrades',
                },
            ],
        });
    }
    async publish() {
        const bind = await this.requireBind();
        if (!bind)
            return true;
        const raw = this.parseMsgPrefix();
        const match = /^(寄售|求购)\s+发布\s+(.+)$/.exec(raw);
        const kindZh = match?.[1] || '寄售';
        const type = kindZh === '求购' ? 'wanted' : 'consignment';
        const parts = (match?.[2] || '').trim().split(/\s+/);
        const rawItemName = parts[0] || '';
        let quantity = 1;
        let restStart = 1;
        if (parts[1] && /^\d+$/.test(parts[1])) {
            quantity = Number(parts[1]);
            restStart = 2;
        }
        const extra = parts.slice(restStart).join(' ');
        const actorName = this.e.sender?.card || this.e.sender?.nickname || bind.nickname || `UID:${bind.uid}`;
        const res = await publishTrade({
            type,
            rawItemName,
            quantity,
            priceRef: type === 'wanted' ? extra || '面议/互换' : undefined,
            note: type === 'consignment' ? extra : undefined,
            actorQq: String(this.e.user_id),
            actorName,
            groupId: this.e.group_id ? String(this.e.group_id) : undefined,
        });
        if (!res.ok || !res.trade) {
            await this.reply(res.message);
            return true;
        }
        const buttons = new PlanetButtons(this.e).revoke(`撤销${kindZh}`, `${kindZh} 完成 ${res.trade.id}`);
        const fallback = `${res.message}\n物品：${res.trade.itemName} x${res.trade.quantity}\n${TRADE_COMPLIANCE_TIP}`;
        return this.replyRender('card/index.html', {
            enTitle: 'MARKET BOARD',
            title: `${kindZh}信息已提交`,
            subtitle: `${res.trade.itemName} × ${res.trade.quantity}`,
            sourceLabel: '社区交易桥接',
            sections: [
                {
                    title: res.trade.status === 'pending_review' ? '已转入审核' : '上架详情',
                    badge: res.trade.status === 'pending_review' ? '待审' : kindZh,
                    badgeType: res.trade.status === 'pending_review' ? 'warn' : 'mint',
                    rows: [
                        { label: '编号', value: res.trade.id },
                        { label: '物品', value: `${res.trade.itemName} × ${res.trade.quantity}` },
                        ...(res.trade.priceRef ? [{ label: '参考报价', value: res.trade.priceRef }] : []),
                        ...(res.trade.note ? [{ label: '备注', value: res.trade.note }] : []),
                        { label: '发布人', value: `${res.trade.authorName}（UID ${bind.uid}）` },
                    ],
                },
            ],
            notice: TRADE_COMPLIANCE_TIP,
        }, fallback, buttons);
    }
    async closeTrade() {
        const raw = this.parseMsgPrefix();
        const match = /^(寄售|求购)\s+(完成|关闭|删除)\s+(\S+)$/.exec(raw);
        const id = match?.[3] || '';
        const isAdmin = this.isGroupAdminOrMaster();
        const actorQq = String(this.e.user_id);
        const res = await sourceManager.mutate('trade', (adapter, ctx) => adapter.closeTrade?.(id, actorQq, isAdmin, ctx));
        if (!res.ok || !res.data?.ok) {
            await this.reply(res.data?.reason || res.error || `操作失败：未找到编号 ${id}`);
            return true;
        }
        await this.reply(`已关闭交易单（编号：${id}）。`);
        return true;
    }
    async listTrades() {
        const raw = this.parseMsgPrefix();
        const type = raw.startsWith('求购') ? 'wanted' : 'consignment';
        const label = type === 'wanted' ? '求购' : '寄售';
        const res = await sourceManager.queryFirst('trade', (adapter, ctx) => adapter.getTrades?.(type, ctx));
        const open = (res.data || []).filter(t => t.status === 'open');
        if (!open.length) {
            await this.reply(`当前暂无${label}记录。发送「p${label} 发布 <物品名> ...」即可上架！\n${TRADE_COMPLIANCE_TIP}`);
            return true;
        }
        const slice = open.slice(0, 6);
        const fallback = [
            `【星谷${label}市场】（来源：${res.meta.sourceName}${res.meta.isMock ? ' · Mock' : ''}）`,
            ...slice.map(t => `▸ [${t.id}] ${t.itemName} x${t.quantity}${t.priceRef ? ` | 参考：${t.priceRef}` : ''}${t.note ? ` | ${t.note}` : ''}（${t.authorName} · ${formatShortTime(t.createdAt)}）`),
            `\n${TRADE_COMPLIANCE_TIP}`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: type === 'wanted' ? 'WANTED LIST' : 'CONSIGNMENT',
            title: `星谷${label}行情列表`,
            subtitle: `当前展示 ${slice.length} 条公开需求`,
            sourceLabel: `${res.meta.sourceName}${res.meta.isMock ? '（Mock）' : ''}`,
            isMock: res.meta.isMock,
            sections: slice.map(t => ({
                title: `${t.itemName} × ${t.quantity}`,
                badge: label,
                badgeType: type === 'wanted' ? 'gold' : 'mint',
                rows: [
                    { label: '编号', value: t.id },
                    ...(t.priceRef ? [{ label: '参考价', value: t.priceRef }] : []),
                    ...(t.note ? [{ label: '备注', value: t.note }] : []),
                    { label: '发布人', value: `${t.authorName} · ${formatShortTime(t.createdAt)}` },
                ],
            })),
            notice: TRADE_COMPLIANCE_TIP,
        }, fallback);
    }
}
//# sourceMappingURL=trade.js.map