import _ from 'lodash';
import { rulePrefix, TRADE_COMPLIANCE_TIP } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getVegTickets, getVegPreset, publishVegPrice } from '../lib/siteApi.js';
registerHelpModule({
    id: 'trade',
    title: '星谷交易',
    icon: '💰',
    priority: 30,
    items: [
        { title: '今日菜价', desc: '查看/筛选星光小站今日菜价', commands: ['菜价', '菜价 <农作物>'] },
        { title: '发布菜价', desc: '按站点作物顺序发布三档菜价（需绑定账号）', commands: ['菜价 发布 <价1> <价2> <价3>'] },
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
            await this.reply(`星光小站当前需填写 ${crops.length} 个菜价：${crops.map((c, i) => `${i + 1}=${c}`).join('，')}`);
            return true;
        }
        try {
            await publishVegPrice(bind, crops.length ? crops : ['菜价1', '菜价2', '菜价3'], prices);
            const map = (crops.length ? crops : ['菜价1', '菜价2', '菜价3']).map((c, i) => `菜价${i + 1}（${c}）= ${prices[i]}`).join('\n');
            await this.reply(`已发布今日菜价到星光小站：\n${map}\n（发布身份：${bind.gameName || bind.nickname} / ${bind.uid}）\n${TRADE_COMPLIANCE_TIP}`);
        }
        catch (e) {
            await this.reply(`发布失败：${e?.message || e}`);
        }
        return true;
    }
    async list() {
        const raw = this.parseMsgPrefix();
        const m = /^(?:今日)?菜价(?:\s+(.+))?$/.exec(raw);
        const kw = (m?.[1] || '').trim();
        let tickets = [];
        try {
            tickets = await getVegTickets();
        }
        catch (e) {
            await this.reply(`读取菜价失败：${e?.message || e}`);
            return true;
        }
        if (kw)
            tickets = tickets.filter(t => `${t.title} ${t.content}`.includes(kw));
        const crops = await this.presetText();
        const hint = crops.length ? `\n发布格式：p菜价 发布 <价1> <价2> <价3>（顺序：${crops.map((c, i) => `${i + 1}=${c}`).join('，')}）` : '';
        if (!tickets.length) {
            await this.reply(`今日暂无菜价数据。${hint}`);
            return true;
        }
        const rows = tickets.map(t => ({ name: t.title || '菜价', meta: t.authorName || '', img: null }));
        const title = kw ? `今日菜价 · ${kw}` : '今日菜价';
        return this.replyPaged(title, rows, { cols: 3, banner: { kind: 'brand' }, enTitle: 'VEG PRICE' });
    }
}
//# sourceMappingURL=vegPrice.js.map