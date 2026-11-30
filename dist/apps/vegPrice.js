import _ from 'lodash';
import { formatShortTime, rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { queryVegPrices } from '../model/community.js';
registerHelpModule({
    id: 'vegPrice',
    title: '今日菜价',
    icon: '📈',
    priority: 15,
    items: [
        {
            title: '查询今日菜价',
            desc: '查看最新一轮今日菜价行情（涨红跌绿）及下一轮刷新倒计时',
            commands: ['菜价', '今日菜价'],
        },
        {
            title: '单种菜价排行',
            desc: '查看指定作物的当前菜价排行对比（按报价降序）',
            commands: ['菜价 <作物名>', '菜价排行 <作物名>'],
        },
        {
            title: '订阅菜价刷新提醒',
            desc: '群管理员开启/关闭每轮菜价刷新前定时推送',
            commands: ['菜价订阅'],
            adminOnly: true,
        },
    ],
});
export class VegPrice extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]VegPrice',
            dsc: '星布谷地今日菜价与刷新提醒',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'vegPrice', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(今日)?菜价订阅$`,
                    fnc: 'toggleSubscribe',
                },
                {
                    reg: `${rulePrefix}\\s*(?:今日)?菜价(?:排行)?(?:\\s+(.+))?$`,
                    fnc: 'queryPrice',
                },
            ],
        });
        const subCfg = settings.getConfig('subscribe');
        this.task = [
            {
                name: 'Planet-Plugin菜价刷新前提醒',
                cron: subCfg?.vegPriceCron || '0 50 7,19 * * ?',
                fnc: () => this.pushVegPriceReminder(),
            },
        ];
    }
    async queryPrice() {
        const raw = this.parseMsgPrefix();
        const match = /^(?:今日)?菜价(?:排行)?(?:\s+(.+))?$/.exec(raw);
        const cropQuery = match?.[1]?.trim();
        const { round, focusCrop, cropRanking, meta, error } = await queryVegPrices(cropQuery);
        if (!round) {
            await this.reply(`菜价查询失败：${error || '暂无行情数据，请稍后重试'}`);
            return true;
        }
        if (cropQuery && !focusCrop) {
            const crops = round.items.map(i => i.crop).join('、');
            await this.reply(`本轮未收录「${cropQuery}」报价。当前已有作物：${crops}`);
            return true;
        }
        const sourceBadge = `${meta.sourceName}${meta.isMock ? '（Mock演示）' : ''}${meta.fromCache ? ` · 缓存(${formatShortTime(meta.fetchedAt)})` : ''}`;
        const fallbackLines = [
            `【今日菜价行情】（${sourceBadge}）`,
            `轮次：${round.roundLabel} | 距下一轮刷新约 ${round.countdownText}`,
            ...round.items.map(i => `▸ ${i.crop}：¥${i.price}（前轮 ¥${i.prevPrice}，${i.changePct > 0 ? '涨+' : i.changePct < 0 ? '跌' : ''}${i.changePct}%）`),
            ...(focusCrop && cropRanking?.length
                ? [
                    `\n【${focusCrop.crop} 单种菜价排行】`,
                    ...cropRanking.map((r, idx) => `#${idx + 1} ${r.crop}：¥${r.price}（${r.changePct > 0 ? '+' : ''}${r.changePct}% · ${r.reporter || '社区玩家'}）`),
                ]
                : []),
            '\n上报入口：https://xbgd.sanha2333.cn/',
        ];
        return this.replyRender('vegPrice/index.html', {
            round,
            focusCrop,
            cropRanking,
            sourceLabel: sourceBadge,
            isMock: meta.isMock,
        }, fallbackLines.join('\n'));
    }
    async toggleSubscribe() {
        if (!this.e.isGroup) {
            await this.reply('菜价订阅仅支持在群聊中由群管理员或 Bot 主人设置。');
            return true;
        }
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅群管理员或 Bot 主人可开关本群菜价提醒。');
            return true;
        }
        const groupId = String(this.e.group_id);
        const subCfg = settings.getConfig('subscribe');
        const groups = Array.isArray(subCfg.vegPriceGroups) ? subCfg.vegPriceGroups : [];
        if (groups.includes(groupId)) {
            settings.removeArrayleConfig('subscribe', 'vegPriceGroups', groupId);
            await this.reply('已关闭本群菜价刷新前提醒。');
        }
        else {
            settings.addArrayleConfig('subscribe', 'vegPriceGroups', groupId);
            await this.reply('已开启本群菜价刷新前提醒（默认每轮刷新前 10 分钟，约 07:50 / 19:50 推送）。');
        }
        return true;
    }
    async pushVegPriceReminder() {
        const subCfg = settings.getConfig('subscribe');
        const groups = Array.isArray(subCfg.vegPriceGroups) ? subCfg.vegPriceGroups : [];
        if (!groups.length || typeof Bot === 'undefined')
            return;
        const { round, meta } = await queryVegPrices();
        if (!round)
            return;
        const top3 = round.items
            .slice(0, 3)
            .map(i => `${i.crop} ¥${i.price}(${i.changePct > 0 ? '+' : ''}${i.changePct}%)`)
            .join('、');
        const msg = [
            '【今日菜价刷新预警】',
            `下一轮菜价即将刷新（约 ${round.countdownText}）！`,
            `本轮热门行情：${top3}`,
            `数据来源：${meta.sourceName}${meta.isMock ? '（Mock）' : ''}`,
            '行情页：https://xbgd.sanha2333.cn/',
        ].join('\n');
        for (const gid of groups) {
            try {
                await Bot.pickGroup(Number(gid) || gid)?.sendMsg(msg);
            }
            catch {
            }
        }
    }
}
//# sourceMappingURL=vegPrice.js.map