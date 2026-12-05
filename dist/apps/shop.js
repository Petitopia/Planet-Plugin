import _ from 'lodash';
import { rulePrefix, TRADE_COMPLIANCE_TIP } from '../lib/common.js';
import { fuzzyFilter } from '../utils/fuzzy.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getShopItems, getFeaturedFlowers, publishShop } from '../lib/siteApi.js';
import { resolveImg } from '../lib/planetData.js';
registerHelpModule({
    id: 'trade',
    title: '星谷交易',
    icon: '💰',
    priority: 30,
    items: [
        { title: '格连商店', desc: '查看星光小站格连商店已发布商品，或按名称筛选', commands: ['商店', '商店 <商品名>'] },
        { title: '发布商品', desc: '把商品发布到星光小站，可一次发多个（商品名用空格分隔，需绑定账号）', commands: ['商店 发布 <商品名1> <商品名2> …'] },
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
        const rawNames = (m?.[1] || '').trim();
        if (!rawNames)
            return true;
        const names = rawNames.split(/\s+/).map((x) => x.trim()).filter(Boolean);
        if (!names.length)
            return true;
        const bind = await this.requireBind();
        if (!bind)
            return true;
        const ok = [];
        const fail = [];
        for (const name of names) {
            try {
                await publishShop(bind, name);
                ok.push(name);
            }
            catch (e) {
                fail.push(`${name}（${e?.message || e}）`);
            }
        }
        const lines = [`格连商店发布完成：成功 ${ok.length} 件${fail.length ? `，失败 ${fail.length} 件` : ''}`];
        if (ok.length)
            lines.push(...ok.map((n) => `· ${n}`));
        if (fail.length)
            lines.push('失败：', ...fail.map((n) => `· ${n}`));
        lines.push(`（发布身份：${bind.gameName || bind.nickname} ｜ 星空码：${bind.starCode}）`);
        lines.push(TRADE_COMPLIANCE_TIP);
        await this.tradeReply(lines.join('\n'));
        return true;
    }
    async listShop() {
        const raw = this.parseMsgPrefix();
        const m = /^商店(?:\s+(.+))?$/.exec(raw);
        let kw = (m?.[1] || '').trim();
        const pm = /^图片(?:\s*(\d+))?$/.exec(kw);
        const imageMode = !!pm;
        const pageNo = pm && pm[1] ? Number(pm[1]) : 1;
        if (imageMode)
            kw = '';
        let rows = [];
        let norm = [];
        let itemsAll = [];
        let title = '格连商店';
        try {
            let items = await getShopItems();
            itemsAll = items;
            if (kw) {
                const b = items.filter(i => (i.itemName || '').includes(kw));
                items = b.length ? b : fuzzyFilter(items, kw, i => i.itemName || '');
            }
            rows = items.map(i => ({ name: i.itemName, meta: `${i.authorName || '匿名'}${i.starCode ? ' · ' + i.starCode : ''}`, img: resolveImg(i.itemName) }));
            norm = items.map(i => ({ name: i.itemName, star: i.starCode || '-', author: i.authorName || '' }));
            if (!rows.length && kw) {
                let fl = await getFeaturedFlowers();
                fl = fl.filter(f => (f.flower || '').includes(kw));
                if (fl.length) {
                    title = `花卉种子 · ${kw}`;
                    rows = fl.map(f => ({ name: f.flower, meta: f.starCode || f.authorUid || '', img: resolveImg(f.flower) }));
                    norm = fl.map(f => ({ name: f.flower, star: f.starCode || f.authorUid || '-', author: '' }));
                }
            }
        }
        catch (e) {
            await this.tradeReply(`读取格连商店失败：${e?.message || e}`);
            return true;
        }
        if (!rows.length) {
            await this.tradeReply(kw ? `格连商店暂无「${kw}」相关商品。` : '格连商店暂无已发布商品。');
            return true;
        }
        if (imageMode) {
            const seen = new Set();
            const byStar = new Map();
            for (const it of (itemsAll || [])) {
                const nm = String(it.itemName || '').trim();
                if (!nm || seen.has(nm))
                    continue;
                seen.add(nm);
                if (!it.starCode || !/^[A-Za-z0-9]{4,20}$/.test(String(it.starCode)))
                    continue;
                const k = it.starCode;
                if (!byStar.has(k))
                    byStar.set(k, []);
                byStar.get(k).push({ name: nm, img: resolveImg(nm) });
            }
            const grp = [...byStar.keys()].sort().map((k) => ({ label: `星空码 ${k}`, items: byStar.get(k).sort((a, b) => a.name.localeCompare(b.name, 'zh')) }));
            return this.replyGroupedPages(title, grp, { cols: 6, page: 100, pageNo, cmd: '商店 图片', banner: { kind: 'brand' }, enTitle: 'GLENN SHOP' });
        }
        return this.replyTextForward(title, this.groupStarEntries(norm, it => `· ${it.name}`), '使用星空码访问星球即可');
    }
    async flowerSeeds() {
        const raw = this.parseMsgPrefix();
        const m = /^花卉种子(?:\s+(.+))?$/.exec(raw);
        const kw = (m?.[1] || '').trim();
        try {
            let items = await getFeaturedFlowers();
            if (kw) {
                const b = items.filter(f => (f.flower || '').includes(kw));
                items = b.length ? b : fuzzyFilter(items, kw, f => f.flower || '');
            }
            if (!items.length) {
                await this.tradeReply(kw ? `暂无「${kw}」花卉种子数据。` : '暂无特色花卉种子数据。');
                return true;
            }
            const title = kw ? `花卉种子 · ${kw}` : '特色花卉种子';
            const rows = items.map(f => ({ name: f.flower, meta: `${f.starCode || ''} ${f.authorUid ? '· ' + f.authorUid : ''}`.trim(), img: resolveImg(f.flower) }));
            const norm = items.map(f => ({ name: f.flower, star: f.starCode || f.authorUid || '-', author: '' }));
            const byVar = {};
            for (const it of norm) {
                const v = it.name || '花卉种子';
                (byVar[v] = byVar[v] || []).push(it);
            }
            const vars = Object.keys(byVar).sort((a, b) => byVar[b].length - byVar[a].length || a.localeCompare(b));
            const vEntries = vars.map(v => {
                const list = byVar[v];
                const body = list.map((x, i) => `${i + 1}. ${x.star}`).join('\n');
                return { nick: v, text: `${v}（${list.length}个）：\n${body}` };
            });
            return this.replyTextForward(title, vEntries, '使用星空码访问星球即可');
        }
        catch (e) {
            await this.tradeReply(`读取花卉种子失败：${e?.message || e}`);
        }
        return true;
    }
}
//# sourceMappingURL=shop.js.map