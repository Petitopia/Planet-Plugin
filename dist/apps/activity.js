import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getActivities } from '../lib/siteApi.js';
registerHelpModule({
    id: 'community',
    title: '星谷社区',
    icon: '🌌',
    priority: 40,
    items: [{ title: '社区活动', desc: '查看星光小站社区活动列表与详情', commands: ['社区活动', '社区活动 <编号>'] }],
});
export class Activity extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Activity', dsc: '星光小站社区活动', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'activity', 71),
            rule: [
                { reg: `${rulePrefix}\\s*社区活动\\s+(\\d+)$`, fnc: 'detail' },
                { reg: `${rulePrefix}\\s*社区活动$`, fnc: 'list' },
            ],
        });
        this.last = [];
    }
    async list() {
        try {
            this.last = await getActivities();
        }
        catch (e) {
            await this.reply(`读取社区活动失败：${e?.message || e}`);
            return true;
        }
        if (!this.last.length) {
            await this.reply('暂无社区活动。');
            return true;
        }
        const rows = this.last.map((a, i) => ({ name: `#${i + 1} ${a.title}`, meta: `${a.startTime || ''}${a.endTime ? ' ~ ' + a.endTime : ''}`, img: null }));
        const fb = ['【社区活动】', ...this.last.map((a, i) => `#${i + 1} ${a.title}｜${a.startTime || ''}${a.endTime ? '~' + a.endTime : ''}`)].join('\n');
        return this.replyRender('datalist/index.html', { enTitle: 'EVENTS', title: '社区活动', subtitle: `共 ${this.last.length} 个`, sourceLabel: '星光小站', banner: { kind: 'brand' }, cols: 3, groups: [{ items: rows }], foot: 'p社区活动 <编号> 查看详情' }, fb);
    }
    async detail() {
        const raw = this.parseMsgPrefix();
        const m = /^社区活动\s+(\d+)$/.exec(raw);
        const no = Number(m?.[1]);
        if (!no)
            return true;
        if (!this.last.length) {
            try {
                this.last = await getActivities();
            }
            catch { }
        }
        const a = this.last[no - 1];
        if (!a) {
            await this.reply(`未找到活动 #${no}，请先 p社区活动 查看列表。`);
            return true;
        }
        const fb = [`【${a.title}】`, `报名：${a.signupTime || '-'}`, `开始：${a.startTime || '-'}`, `结束：${a.endTime || '-'}`, a.link ? `链接：${a.link}` : '', '', (a.detail || '').slice(0, 800)].join('\n');
        return this.replyRender('card/index.html', {
            banner: { kind: 'brand' },
            enTitle: 'EVENT', title: a.title, subtitle: `活动编号 #${no}`, sourceLabel: '星光小站',
            sections: [
                { title: '时间', badge: '', rows: [{ label: '报名', value: a.signupTime || '-' }, { label: '开始', value: a.startTime || '-' }, { label: '结束', value: a.endTime || '-' }] },
                { title: '详情', rows: [{ label: '', value: (a.detail || '').slice(0, 600) || '-' }] },
            ],
            notice: a.link ? `链接：${a.link}` : undefined,
        }, fb);
    }
}
//# sourceMappingURL=activity.js.map