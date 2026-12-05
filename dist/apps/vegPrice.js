import _ from 'lodash';
import { rulePrefix, TRADE_COMPLIANCE_TIP } from '../lib/common.js';
import { fuzzyFilter } from '../utils/fuzzy.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getVegTickets, getVegPreset, publishVegPrice } from '../lib/siteApi.js';
import { resolveImg } from '../lib/planetData.js';
registerHelpModule({
    id: 'trade',
    title: '星谷交易',
    icon: '💰',
    priority: 30,
    items: [
        { title: '今日菜价', desc: '查看/筛选星光小站今日菜价', commands: ['菜价', '菜价 <农作物>'] },
        { title: '发布菜价', desc: '按菜价板作物顺序发布三档菜价（需绑定账号）', commands: ['菜价 发布 <价1> <价2> <价3>'] },
    ],
});
export class VegPrice extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]VegPrice', dsc: '星光小站今日菜价', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'vegPrice', 70),
            rule: [
                { reg: `${rulePrefix}\\s*菜价\\s*发布\\s+(\\S+)\\s+(\\S+)\\s+(\\S+)$`, fnc: 'publish' },
                { reg: `${rulePrefix}\\s*(?:今日)?菜价(?:\\s+(.+))?$`, fnc: 'list' },
            ],
        });
    }
    async presetText() {
        try {
            const p = await getVegPreset();
            return p.length ? p : [];
        }
        catch {
            return [];
        }
    }
    async publish() {
        const raw = this.parseMsgPrefix();
        const m = /^菜价\s*发布\s+(\S+)\s+(\S+)\s+(\S+)$/.exec(raw);
        if (!m)
            return true;
        const prices = [m[1], m[2], m[3]];
        const crops = await this.presetText();
        const bind = await this.requireBind();
        if (!bind)
            return true;
        if (crops.length && crops.length !== prices.length) {
            await this.tradeReply(`星光小站当前需填写 ${crops.length} 个菜价：${crops.map((c, i) => `${i + 1}=${c}`).join('，')}`);
            return true;
        }
        try {
            await publishVegPrice(bind, crops.length ? crops : ['菜价1', '菜价2', '菜价3'], prices);
            const map = (crops.length ? crops : ['菜价1', '菜价2', '菜价3']).map((c, i) => `菜价${i + 1}（${c}）= ${prices[i]}`).join('\n');
            await this.tradeReply(`已发布今日菜价到星光小站：\n${map}\n（发布身份：${bind.gameName || bind.nickname} ｜ 星空码：${bind.starCode}）\n${TRADE_COMPLIANCE_TIP}`);
        }
        catch (e) {
            await this.tradeReply(`发布失败：${e?.message || e}`);
        }
        return true;
    }
    async list() {
        const raw = this.parseMsgPrefix();
        const m = /^(?:今日)?菜价(?:\s+(.+))?$/.exec(raw);
        let kw = (m?.[1] || '').trim();
        const pm = /^图片(?:\s*(\d+))?$/.exec(kw);
        const imageMode = !!pm;
        const pageNo = pm && pm[1] ? Number(pm[1]) : 1;
        if (imageMode)
            kw = '';
        let tickets = [];
        try {
            tickets = await getVegTickets();
        }
        catch (e) {
            await this.tradeReply(`读取菜价失败：${e?.message || e}`);
            return true;
        }
        if (kw) {
            const b = tickets.filter(t => `${t.title || ''} ${t.content || ''} ${t.cropName || ''}`.includes(kw));
            tickets = b.length ? b : fuzzyFilter(tickets, kw, t => t.cropName || t.title || '');
        }
        const crops = await this.presetText();
        const hint = crops.length ? `\n发布格式：p菜价 发布 <价1> <价2> <价3>（顺序：${crops.map((c, i) => `${i + 1}=${c}`).join('，')}）` : '';
        if (!tickets.length) {
            await this.tradeReply(`今日暂无菜价数据。${hint}`);
            return true;
        }
        const title = kw ? `菜价 · ${kw}` : '今日菜价';
        if (imageMode) {
            const rows = [...tickets].sort((a, b) => (Number(b.price) || -1) - (Number(a.price) || -1)).map(t => ({
                name: t.cropName ? `${t.cropName} · ${t.price ?? '-'}` : (t.title || '菜价'),
                meta: [t.starCode ? `星空码 ${t.starCode}` : '', t.authorName || ''].filter(Boolean).join(' · '),
                img: resolveImg(t.cropName || t.title),
            }));
            return this.replyPaged(title, rows, { cols: 3, page: 100, pageNo, firstOnly: true, cmd: '菜价 图片', banner: { kind: 'brand' }, enTitle: 'VEG PRICE' });
        }
        const cropMap = {};
        for (const t of tickets) {
            const crop = t.cropName || t.title || '菜价';
            const pv = Number(t.price);
            const price = isNaN(pv) ? (t.price ?? '-') : pv;
            (cropMap[crop] = cropMap[crop] || []).push({ star: t.starCode || '-', price });
        }
        const cropList = Object.keys(cropMap);
        const maxOf = (c) => Math.max(...cropMap[c].map((x) => typeof x.price === 'number' ? x.price : -1));
        cropList.sort((a, b) => maxOf(b) - maxOf(a));
        const entries = cropList.map((crop) => {
            const arr = cropMap[crop].sort((a, b) => (typeof b.price === 'number' ? b.price : -1) - (typeof a.price === 'number' ? a.price : -1));
            const body = arr.map((x, i) => `${i + 1}. ${x.star}  ${x.price}碎钱`).join('\n');
            return { nick: crop, text: `${crop}菜价排行：\n${body}` };
        });
        return this.replyTextForward(title, entries, '使用星空码访问星球即可');
    }
}
//# sourceMappingURL=vegPrice.js.map