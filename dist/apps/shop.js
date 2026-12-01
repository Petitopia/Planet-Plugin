import _ from 'lodash';
import { rulePrefix, TRADE_COMPLIANCE_TIP } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getShopItems, getFeaturedFlowers, publishShop } from '../lib/siteApi.js';
registerHelpModule({
    id: 'trade',
    title: '星谷交易',
    icon: '💰',
    priority: 30,
    items: [
        { title: '格连商店', desc: '查看星光小站格连商店已发布商品，或按名称筛选', commands: ['商店', '商店 <商品名>'] },
        { title: '发布商品', desc: '把商品发布到星光小站（需绑定账号）', commands: ['商店 发布 <商品名>'] },
        { title: '特色花卉种子', desc: '查看/筛选星光小站特色花卉种子数据', commands: ['花卉种子', '花卉种子 <花卉名>'] },
    ],
});
export class Shop extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Shop', dsc: '格连商店 / 花卉种子（对接星光小站）', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'shop', 70),
            rule: [
                { reg: `${rulePrefix}\\s*商店\\s*发布\\s+(.+)$`, fnc: 'publish' },
                { reg: `${rulePrefix}\\s*花卉种子(?:\\s+(.+))?$`, fnc: 'flowerSeeds' },
                { reg: `${rulePrefix}\\s*商店(?:\\s+(.+))?$`, fnc: 'listShop' },
            ],
        });
    }
    async publish() {
        const raw = this.parseMsgPrefix();
        const m = /^商店\s*发布\s+(.+)$/.exec(raw);
        const itemName = (m?.[1] || '').trim();
        if (!itemName)
            return true;
        const bind = await this.requireBind();
        if (!bind)
            return true;
        try {
            await publishShop(bind, itemName);
            await this.reply(`已发布到星光小站格连商店：${itemName}\n（发布身份：${bind.gameName || bind.nickname} / ${bind.uid}）\n${TRADE_COMPLIANCE_TIP}`);
        }
        catch (e) {
            await this.reply(`发布失败：${e?.message || e}`);
        }
        return true;
    }
    async listShop() {
        const raw = this.parseMsgPrefix();
        const m = /^商店(?:\s+(.+))?$/.exec(raw);
        const kw = (m?.[1] || '').trim();
        let rows = [];
        let title = '格连商店';
        try {
            let items = await getShopItems();
            if (kw)
                items = items.filter(i => (i.itemName || '').includes(kw));
            rows = items.map(i => ({ name: i.itemName, meta: `${i.authorName || '匿名'}${i.starCode ? ' · ' + i.starCode : ''}`, img: null }));
            if (!rows.length && kw) {
                let fl = await getFeaturedFlowers();
                fl = fl.filter(f => (f.flower || '').includes(kw));
                if (fl.length) {
                    title = `花卉种子 · ${kw}`;
                    rows = fl.map(f => ({ name: f.flower, meta: f.starCode || f.authorUid || '', img: null }));
                }
            }
        }
        catch (e) {
            await this.reply(`读取格连商店失败：${e?.message || e}`);
            return true;
        }
        if (!rows.length) {
            await this.reply(kw ? `格连商店暂无「${kw}」相关商品。` : '格连商店暂无已发布商品。');
            return true;
        }
        const fb = [`【${title}】共 ${rows.length} 条`, ...rows.slice(0, 40).map((r, i) => `${i + 1}. ${r.name}（${r.meta}）`)].join('\n');
        return this.replyPaged(title, rows, { cols: 4, banner: { kind: 'brand' }, enTitle: 'GLENN SHOP' });
    }
    async flowerSeeds() {
        const raw = this.parseMsgPrefix();
        const m = /^花卉种子(?:\s+(.+))?$/.exec(raw);
        const kw = (m?.[1] || '').trim();
        try {
            let items = await getFeaturedFlowers();
            if (kw)
                items = items.filter(f => (f.flower || '').includes(kw));
            if (!items.length) {
                await this.reply(kw ? `暂无「${kw}」花卉种子数据。` : '暂无特色花卉种子数据。');
                return true;
            }
            const rows = items.map(f => ({ name: f.flower, meta: `${f.starCode || ''} ${f.authorUid ? '· ' + f.authorUid : ''}`.trim(), img: null }));
            const fb = [`【特色花卉种子】共 ${rows.length} 条`, ...rows.slice(0, 40).map((r, i) => `${i + 1}. ${r.name}（${r.meta}）`)].join('\n');
            return this.replyPaged(title, rows, { cols: 4, banner: { kind: 'brand' }, enTitle: 'FEATURED FLOWERS' });
        }
        catch (e) {
            await this.reply(`读取花卉种子失败：${e?.message || e}`);
        }
        return true;
    }
}
//# sourceMappingURL=shop.js.map