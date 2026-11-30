import fs from 'fs';
import path from 'path';
import _ from 'lodash';
import { formatShortTime, rulePrefix, shortId, TRADE_COMPLIANCE_TIP } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { resourcesPath } from '../lib/path.js';
import { moderateText } from '../lib/safety.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
registerHelpModule({
    id: 'shop',
    title: '商店与卡池',
    icon: '🛍️',
    priority: 60,
    items: [
        {
            title: '格连商店 / 电视购物',
            desc: '查看商店轮换机制与玩家上报的今日刷新物品',
            commands: ['商店', '商店 上报 <内容>'],
        },
        {
            title: '家具/部件卡池说明',
            desc: '查看卡池出货机制、定价档位与公测定轨说明',
            commands: ['卡池'],
        },
    ],
});
export class Shop extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Shop',
            dsc: '星布谷地格连商店、电视购物与卡池机制',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'shop', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*商店\\s+上报\\s+(.+)$`,
                    fnc: 'reportShop',
                },
                {
                    reg: `${rulePrefix}\\s*商店$`,
                    fnc: 'queryShop',
                },
                {
                    reg: `${rulePrefix}\\s*卡池$`,
                    fnc: 'queryGachaInfo',
                },
            ],
        });
    }
    loadShopStatic() {
        try {
            return JSON.parse(fs.readFileSync(path.join(resourcesPath, 'data/shop.json'), 'utf8'));
        }
        catch {
            return {};
        }
    }
    async reportShop() {
        const bind = await this.requireBind();
        if (!bind)
            return true;
        const raw = this.parseMsgPrefix();
        const match = /^商店\s+上报\s+(.+)$/.exec(raw);
        const text = (match?.[1] || '').trim();
        const mod = moderateText(text);
        if (!mod.allowed) {
            await this.reply(mod.reason || '上报内容不合法');
            return true;
        }
        const items = text.split(/[,，、\s]+/).filter(Boolean);
        const report = {
            id: shortId('sh'),
            shopType: text.includes('电视') ? 'tv' : 'glenn',
            items: items.length ? items : [text],
            note: text,
            authorQq: String(this.e.user_id),
            authorName: this.e.sender?.card || this.e.sender?.nickname || bind.nickname || `UID:${bind.uid}`,
            status: mod.reviewRequired ? 'pending_review' : 'approved',
            reportedAt: new Date().toISOString(),
        };
        const res = await sourceManager.mutate('shop', (adapter, ctx) => adapter.createShopReport?.(report, ctx));
        if (!res.ok || !res.data) {
            await this.reply(`上报失败：${res.error || '请稍后重试'}`);
            return true;
        }
        await this.reply(mod.reviewRequired
            ? `商店上报已提交审核（${mod.reason}），编号：${res.data.id}`
            : `感谢上报！当日商店记录已更新（编号：${res.data.id}）。`);
        return true;
    }
    async queryShop() {
        const staticInfo = this.loadShopStatic();
        const res = await sourceManager.queryFirst('shop', (adapter, ctx) => adapter.getShopReports?.(ctx));
        const reports = (res.data || []).filter(r => r.status === 'approved').slice(0, 6);
        const fallback = [
            '【格连商店 & 络米电视购物】',
            `▸ ${staticInfo.glennShop?.title || '格连商店'}：${staticInfo.glennShop?.refreshNote || ''}`,
            `▸ ${staticInfo.tvShopping?.title || '络米电视购物'}：${staticInfo.tvShopping?.refreshNote || ''}`,
            '',
            `今日上报（${res.meta.sourceName}${res.meta.isMock ? ' · Mock' : ''}）：`,
            ...(reports.length
                ? reports.map(r => `- [${r.shopType === 'tv' ? '电视购物' : '格连商店'}] ${r.items.join('、')}（上报：${r.authorName} · ${formatShortTime(r.reportedAt)}）`)
                : ['- 今日暂未收到上报，欢迎发送「p商店 上报 <商品列表>」补充']),
            `\n${TRADE_COMPLIANCE_TIP}`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'GLENN SHOP & TV',
            title: '格连商店与电视购物',
            subtitle: '日常轮换说明 + 今日玩家上报货架',
            sourceLabel: `${res.meta.sourceName}${res.meta.isMock ? '（Mock）' : ''}`,
            isMock: res.meta.isMock,
            sections: [
                {
                    title: '商店轮换机制',
                    badge: '说明',
                    badgeType: 'blue',
                    rows: [
                        { label: '格连商店', value: staticInfo.glennShop?.refreshNote || '每日轮换基础家具与食谱' },
                        { label: '络米电视购', value: staticInfo.tvShopping?.refreshNote || '每日上架限定家居单品' },
                    ],
                },
                {
                    title: '玩家上报货架',
                    badge: `${reports.length} 条`,
                    badgeType: 'mint',
                    rows: reports.length
                        ? reports.map(r => ({
                            label: r.shopType === 'tv' ? '电视购物' : '格连商店',
                            value: `${r.items.join('、')}（${r.authorName} · ${formatShortTime(r.reportedAt)}）`,
                        }))
                        : [{ label: '暂无上报', value: '发送「p商店 上报 商品A 商品B」补充今日刷新内容' }],
                },
            ],
            notice: TRADE_COMPLIANCE_TIP,
        }, fallback);
    }
    async queryGachaInfo() {
        const staticInfo = this.loadShopStatic();
        const g = staticInfo.gachaPool || {};
        const fallback = [
            `【${g.title || '家具与部件卡池说明'}】`,
            `▸ 定价参考：${g.pricing || '待公测确认'}`,
            `▸ 出货机制：${g.mechanism || '待公测确认'}`,
            `▸ 提示：${g.compliance || '仅作机制说明，不引导付费交易'}`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'GACHA MECHANICS',
            title: g.title || '格连商店部件卡池机制说明',
            subtitle: '三测反馈记录与公测跟进说明',
            sourceLabel: g.source || '公开机制整理',
            sections: [
                {
                    title: '卡池要点',
                    badge: '机制科普',
                    badgeType: 'gold',
                    rows: [
                        { label: '定价与券', value: g.pricing || '以游戏内实机为准' },
                        { label: '产出机制', value: g.mechanism || '以游戏内实机为准' },
                        { label: '合规声明', value: g.compliance || '仅做机制说明，不引导消费或交易牟利' },
                    ],
                },
            ],
        }, fallback);
    }
}
//# sourceMappingURL=shop.js.map