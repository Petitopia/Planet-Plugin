import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getActivities, getVegTickets } from '../lib/siteApi.js';
const TYPES = { activity: '活动提醒', veg: '菜价刷新提醒', deadline: '活动截止提醒' };
const sent = new Set();
const ACTIVE_FROM = new Date('2026-12-05T00:00:00+08:00').getTime();
function notYet() { return Date.now() < ACTIVE_FROM; }
function onList(type) { return settings.getConfig('subscribe')?.[`${type}OnGroups`] || []; }
function isOn(type, gid) { return onList(type).includes(String(gid)); }
function parseTime(s) {
    if (!s)
        return null;
    let m = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})/.exec(s);
    if (m)
        return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    m = /(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})/.exec(s);
    if (m) {
        const now = new Date();
        let y = now.getFullYear();
        const d = new Date(y, +m[1] - 1, +m[2], +m[3], +m[4]);
        if (d.getTime() < now.getTime() - 86400000)
            d.setFullYear(y + 1);
        return d;
    }
    return null;
}
function nearNow(t, offsetMs, winMs = 11 * 60 * 1000) {
    if (!t)
        return false;
    return Math.abs(Date.now() - (t.getTime() - offsetMs)) <= winMs;
}
registerHelpModule({
    id: 'reminder',
    title: '全局提醒',
    icon: '🔔',
    priority: 90,
    items: [
        { title: '活动提醒', desc: '社区活动报名开始/开始/报名截至前一天/前1小时，在群内自动发布活动详情（默认开启）', commands: ['提醒', '提醒 设置'] },
        { title: '菜价刷新提醒', desc: '每天 12/20 点前 1 小时提醒今日菜价将刷新并附各菜最高价星空码（默认开启）', commands: ['提醒'] },
        { title: '活动截止提醒', desc: '活动/官方邀请码活动截至前一天自动提醒（默认开启）', commands: ['提醒'] },
    ],
});
async function broadcast(type, msg) {
    if (typeof Bot === 'undefined' || !Bot.gl)
        return 0;
    let n = 0;
    for (const gid of Bot.gl.keys()) {
        if (!isOn(type, gid))
            continue;
        try {
            await Bot.pickGroup(gid)?.sendMsg(msg);
            n++;
        }
        catch { }
    }
    return n;
}
export class Reminder extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Reminder', dsc: '全局提醒（活动/菜价/截止）', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'reminder', 72),
            rule: [
                { reg: `${rulePrefix}\\s*提醒\\s*(开|关)\\s*(活动|菜价|截止)$`, fnc: 'toggle' },
                { reg: `${rulePrefix}\\s*提醒(?:\\s*设置)?$`, fnc: 'status' },
            ],
        });
        this.task = [
            { name: 'Planet-Plugin菜价刷新提醒', cron: '0 0 11,19 * * ?', fnc: () => this.vegReminder() },
            { name: 'Planet-Plugin活动与截止提醒', cron: '0 0/10 * * * ?', fnc: () => this.activityReminder() },
        ];
    }
    async status() {
        const line = Object.entries(TYPES).map(([k, v]) => `${v}：默认关闭（本群${isOn(k, this.e?.group_id) ? '已开启' : '未开启'}）`).join('\n');
        await this.reply(`【全局提醒设置】\n${line}\n\n开关：p提醒 关/开 活动|菜价|截止（任何人可操作）`);
        return true;
    }
    async toggle() {
        const raw = this.parseMsgPrefix();
        const m = /^提醒\s*(开|关)\s*(活动|菜价|截止)$/.exec(raw);
        if (!m)
            return true;
        if (!this.e.isGroup) {
            await this.reply('提醒开关仅支持在群聊中设置。');
            return true;
        }
        const act = m[1];
        const label = m[2];
        const type = label === '活动' ? 'activity' : label === '菜价' ? 'veg' : 'deadline';
        const gid = String(this.e.group_id);
        const key = `${type}OnGroups`;
        if (act === '开') {
            settings.addArrayleConfig('subscribe', key, gid);
            await this.reply(`已开启本群「${TYPES[type]}」。`);
        }
        else {
            settings.removeArrayleConfig('subscribe', key, gid);
            await this.reply(`已关闭本群「${TYPES[type]}」。`);
        }
        return true;
    }
    async vegReminder() {
        if (notYet())
            return;
        let tickets = [];
        try {
            tickets = await getVegTickets();
        }
        catch { }
        const byCrop = {};
        for (const t of tickets) {
            const add = t.additional || {};
            const crops = add.crops || [];
            const prices = add.prices || [];
            crops.forEach((c, i) => {
                const p = Number(prices[i]);
                if (!Number.isFinite(p))
                    return;
                if (!byCrop[c] || p > byCrop[c].price)
                    byCrop[c] = { price: p, code: t.starCode || '' };
            });
        }
        const tops = Object.entries(byCrop).sort((a, b) => b[1].price - a[1].price).slice(0, 6);
        const lines = tops.length ? tops.map(([c, v]) => `${c} 最高 ${v.price}${v.code ? `（星空码 ${v.code}）` : ''}`) : ['（今日暂无菜价数据，刷新后可查看）'];
        const msg = [`【菜价即将刷新】距离今日 12/20 点菜价刷新还有 1 小时，记得去星光小站上报今日菜价～`, ...lines].join('\n');
        await broadcast('veg', msg);
    }
    async activityReminder() {
        if (notYet())
            return;
        let acts = [];
        try {
            acts = await getActivities();
        }
        catch {
            return;
        }
        for (const a of acts) {
            const start = parseTime(a.startTime);
            const end = parseTime(a.endTime);
            const base = `【${a.title}】${a.link ? '\n' + a.link : ''}`;
            if (start && nearNow(start, 60 * 60 * 1000) && !sent.has(`${a.id}:soon`)) {
                sent.add(`${a.id}:soon`);
                await broadcast('activity', `【活动提醒 · 即将开始】1 小时后开始 ${base}`);
            }
            if (start && nearNow(start, 0) && !sent.has(`${a.id}:start`)) {
                sent.add(`${a.id}:start`);
                await broadcast('activity', `【活动提醒 · 已开始】${base}`);
            }
            if (end && nearNow(end, 24 * 60 * 60 * 1000) && !sent.has(`${a.id}:deadline`)) {
                sent.add(`${a.id}:deadline`);
                await broadcast('deadline', `【活动截止提醒 · 明天结束】${base}`);
            }
        }
    }
}
//# sourceMappingURL=reminder.js.map