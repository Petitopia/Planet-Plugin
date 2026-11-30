import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getAllGuides } from '../model/catalog.js';
registerHelpModule({
    id: 'guide',
    title: '开荒与必做',
    icon: '🧭',
    priority: 35,
    items: [
        {
            title: '7 天开荒清单',
            desc: '查看公测第 1~7 天开荒任务与避坑要点',
            commands: ['开荒', '开荒 第3天'],
        },
        {
            title: '每日必做与提醒',
            desc: '查看每日必做清单；群管理员可开启/关闭每日定时推送',
            commands: ['每日必做', '每日提醒'],
        },
    ],
});
export class Guide extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Guide',
            dsc: '星布谷地开荒指引与每日必做',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'guide', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*开荒(?:\\s*第?\\s*(\\d+)\\s*天?)?$`,
                    fnc: 'queryGuide',
                },
                {
                    reg: `${rulePrefix}\\s*每日必做$`,
                    fnc: 'dailyMustDo',
                },
                {
                    reg: `${rulePrefix}\\s*每日提醒$`,
                    fnc: 'toggleDailyRemind',
                },
            ],
        });
        const subCfg = settings.getConfig('subscribe');
        this.task = [
            {
                name: 'Planet-Plugin每日必做提醒',
                cron: subCfg?.dailyGuideCron || '0 30 8 * * ?',
                fnc: () => this.pushDailyReminder(),
            },
        ];
    }
    async queryGuide() {
        const raw = this.parseMsgPrefix();
        const match = /^开荒(?:\s*第?\s*(\d+)\s*天?)?$/.exec(raw);
        const dayNum = match?.[1] ? Number(match[1]) : 0;
        const res = await getAllGuides();
        const days = (res.data || []).sort((a, b) => a.day - b.day);
        if (!days.length) {
            await this.reply('暂无开荒指引数据。');
            return true;
        }
        if (dayNum > 0) {
            const target = days.find(d => d.day === dayNum);
            if (!target) {
                await this.reply(`目前仅收录第 1~${days.length} 天开荒清单，请发送如「p开荒 第3天」。`);
                return true;
            }
            const fallback = [
                `【${target.name}】（三测数据，公测可能调整）`,
                ...target.tasks.map(t => `▸ [${t.priority}优先] ${t.title}（达成：${t.doneCondition}）`),
                '',
                '⚠️ 避坑提示：',
                ...target.pitfalls.map(p => `- ${p}`),
            ].join('\n');
            return this.replyRender('card/index.html', {
                enTitle: `DAY ${target.day} GUIDE`,
                title: target.name,
                subtitle: '来源：布谷工具箱开荒助手结构参照（三测数据，公测可能调整）',
                sourceLabel: res.meta.sourceName,
                sections: [
                    {
                        title: '当日核心任务',
                        badge: `Day ${target.day}`,
                        badgeType: 'mint',
                        rows: target.tasks.map(t => ({
                            label: `${t.priority}优先`,
                            value: `${t.title}（${t.doneCondition}）`,
                        })),
                    },
                    ...(target.pitfalls.length
                        ? [
                            {
                                title: '开荒避坑清单',
                                badge: '注意',
                                badgeType: 'warn',
                                rows: target.pitfalls.map((p, idx) => ({
                                    label: `避坑 ${idx + 1}`,
                                    value: p,
                                })),
                            },
                        ]
                        : []),
                ],
            }, fallback);
        }
        const fallback = [
            '【星布谷地 7 天开荒总览】（三测数据，公测可能调整）',
            ...days.map(d => `▸ 第 ${d.day} 天：${d.tasks.map(t => t.title).join('；')}`),
            '\n查看单日详情：p开荒 第3天 ｜ 每日清单：p每日必做',
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: '7-DAY ROADMAP',
            title: '星布谷地 7 天开荒总览',
            subtitle: '发送「p开荒 第N天」查看当日明细与避坑要点',
            sourceLabel: res.meta.sourceName,
            sections: days.map(d => ({
                title: d.name,
                badge: `Day ${d.day}`,
                badgeType: 'mint',
                rows: d.tasks.map(t => ({
                    label: `${t.priority}优先`,
                    value: t.title,
                })),
            })),
            notice: '注：含三测开荒共识数据，公测实机数值如有调整请以游戏内为准。',
        }, fallback);
    }
    async dailyMustDo() {
        const res = await getAllGuides();
        const mustDos = res.data?.[0]?.dailyMustDo || [];
        if (!mustDos.length) {
            await this.reply('暂无每日必做清单。');
            return true;
        }
        const fallback = [
            '【星布谷地每日必做清单】（三测数据参考）',
            ...mustDos.map((t, i) => `${i + 1}. [${t.priority}] ${t.title}（${t.doneCondition}）`),
            '\n管理员发送「p每日提醒」可开关本群定时推送。',
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'DAILY CHECKLIST',
            title: '星布谷地每日必做清单',
            subtitle: '日常节奏陪伴 · 不漏奖励与高价菜窗口',
            sourceLabel: res.meta.sourceName,
            sections: [
                {
                    title: '每日推荐待办',
                    badge: 'Daily',
                    badgeType: 'gold',
                    rows: mustDos.map(t => ({
                        label: `${t.priority}优先`,
                        value: `${t.title}（${t.doneCondition}）`,
                    })),
                },
            ],
        }, fallback);
    }
    async toggleDailyRemind() {
        if (!this.e.isGroup) {
            await this.reply('每日提醒订阅仅支持在群聊中设置。');
            return true;
        }
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅群管理员或 Bot 主人可开关每日必做提醒。');
            return true;
        }
        const gid = String(this.e.group_id);
        const groups = settings.getConfig('subscribe').dailyGuideGroups || [];
        if (groups.includes(gid)) {
            settings.removeArrayleConfig('subscribe', 'dailyGuideGroups', gid);
            await this.reply('已关闭本群每日必做定时提醒。');
        }
        else {
            settings.addArrayleConfig('subscribe', 'dailyGuideGroups', gid);
            await this.reply('已开启本群每日必做定时提醒（默认每日 08:30 推送）。');
        }
        return true;
    }
    async pushDailyReminder() {
        const groups = settings.getConfig('subscribe').dailyGuideGroups || [];
        if (!groups.length || typeof Bot === 'undefined')
            return;
        const res = await getAllGuides();
        const mustDos = res.data?.[0]?.dailyMustDo || [];
        if (!mustDos.length)
            return;
        const text = [
            '【早安星主 · 今日星布谷地必做提醒】',
            ...mustDos.map((t, i) => `${i + 1}. ${t.title}`),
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
//# sourceMappingURL=guide.js.map