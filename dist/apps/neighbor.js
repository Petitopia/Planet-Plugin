import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { calcBirthdayCountdown, getAllNeighbors } from '../model/catalog.js';
import { fuzzySearch } from '../utils/fuzzy.js';
registerHelpModule({
    id: 'neighbor',
    title: '友邻手册',
    icon: '🐾',
    priority: 50,
    items: [
        {
            title: '友邻图鉴与好感指南',
            desc: '查看全部友邻或指定友邻的增益、礼物偏好与专属委托',
            commands: ['友邻', '友邻 <名字>', '好感 <名字>'],
        },
        {
            title: '友邻生日倒计时',
            desc: '查看近期友邻生日（今天/N天后），管理员可开启每日提醒',
            commands: ['生日', '生日订阅'],
        },
    ],
});
export class Neighbor extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Neighbor',
            dsc: '星布谷地友邻手册与生日提醒',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'neighbor', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*生日订阅$`,
                    fnc: 'toggleBirthdaySub',
                },
                {
                    reg: `${rulePrefix}\\s*生日$`,
                    fnc: 'birthdayList',
                },
                {
                    reg: `${rulePrefix}\\s*(友邻|好感)(?:\\s+(.+))?$`,
                    fnc: 'queryNeighbor',
                },
            ],
        });
        const subCfg = settings.getConfig('subscribe');
        this.task = [
            {
                name: 'Planet-Plugin友邻生日提醒',
                cron: subCfg?.birthdayCron || '0 0 9 * * ?',
                fnc: () => this.pushBirthdayReminder(),
            },
        ];
    }
    async queryNeighbor() {
        const raw = this.parseMsgPrefix();
        const query = raw.replace(/^(友邻|好感)\s*/, '').trim();
        const res = await getAllNeighbors();
        const all = res.data || [];
        let targets = all;
        if (query) {
            const { exact, fuzzy, topSuggestions } = fuzzySearch(all, query, 5);
            targets = exact.length ? exact : fuzzy;
            if (!targets.length) {
                await this.reply(`未找到友邻「${query}」。相近候选：${topSuggestions.map(s => s.name).join('、')}`);
                return true;
            }
        }
        const enriched = targets.map(n => ({
            ...n,
            countdownText: calcBirthdayCountdown(n.birthday).text,
        }));
        const fallback = [
            `【星布谷地友邻手册】`,
            ...enriched.map(n => `▸ ${n.name}（${n.job} | ${n.countdownText}）\n  增益：${n.buff}\n  喜好：${n.giftLikes.join('、')}\n  委托：${n.commission.desc}`),
        ].join('\n');
        return this.replyRender('neighbor/index.html', {
            title: query ? `友邻档案 · ${targets[0].name}` : '星布谷地友邻总览',
            subtitle: '官方公开信息优先，未确认数值严格标注「官方未公开」',
            neighbors: enriched,
            sourceLabel: res.meta.sourceName,
            isMock: res.meta.isMock,
        }, fallback);
    }
    async birthdayList() {
        const res = await getAllNeighbors();
        const all = (res.data || [])
            .map(n => ({
            neighbor: n,
            cd: calcBirthdayCountdown(n.birthday),
        }))
            .sort((a, b) => (a.cd.daysLeft ?? 999) - (b.cd.daysLeft ?? 999));
        const fallback = [
            '【友邻生日倒计时日历】',
            ...all.map(x => `▸ ${x.neighbor.name}（${x.neighbor.birthday}）— ${x.cd.text}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'BIRTHDAY CALENDAR',
            title: '友邻生日倒计时一览',
            subtitle: '提前准备喜好礼物，冲刺 2 心专属委托',
            sourceLabel: res.meta.sourceName,
            sections: [
                {
                    title: '近期生日排期',
                    badge: '日历',
                    badgeType: 'gold',
                    rows: all.map(x => ({
                        label: `${x.neighbor.name} (${x.neighbor.birthday})`,
                        value: `${x.cd.text} · 喜好：${x.neighbor.giftLikes.join('、')}`,
                    })),
                },
            ],
        }, fallback);
    }
    async toggleBirthdaySub() {
        if (!this.e.isGroup) {
            await this.reply('生日提醒订阅仅支持在群聊中开启。');
            return true;
        }
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅群管理员或 Bot 主人可开关友邻生日提醒。');
            return true;
        }
        const gid = String(this.e.group_id);
        const groups = settings.getConfig('subscribe').birthdayGroups || [];
        if (groups.includes(gid)) {
            settings.removeArrayleConfig('subscribe', 'birthdayGroups', gid);
            await this.reply('已关闭本群友邻生日提醒。');
        }
        else {
            settings.addArrayleConfig('subscribe', 'birthdayGroups', gid);
            await this.reply('已开启本群友邻生日提醒（每日 09:00 检查当天与 3 天内生日）。');
        }
        return true;
    }
    async pushBirthdayReminder() {
        const groups = settings.getConfig('subscribe').birthdayGroups || [];
        if (!groups.length || typeof Bot === 'undefined')
            return;
        const res = await getAllNeighbors();
        const upcoming = (res.data || [])
            .map(n => ({ n, cd: calcBirthdayCountdown(n.birthday) }))
            .filter(x => x.cd.daysLeft !== null && x.cd.daysLeft <= 3);
        if (!upcoming.length)
            return;
        const text = [
            '【友邻生日提醒】',
            ...upcoming.map(x => `🎂 ${x.n.name}（${x.n.birthday}）：${x.cd.text}，喜好礼物：${x.n.giftLikes.join('、')}`),
        ].join('\n');
        for (const gid of groups) {
            try {
                await Bot.pickGroup(Number(gid) || gid)?.sendMsg(text);
            }
            catch {
            }
        }
    }
}
//# sourceMappingURL=neighbor.js.map