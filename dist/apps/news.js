import _ from 'lodash';
import { formatShortTime, rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
registerHelpModule({
    id: 'news',
    title: '米游社资讯',
    icon: '📰',
    priority: 65,
    items: [
        {
            title: '查看最新公告与热帖',
            desc: '拉取米游社 planet 版区最新公告、攻略与热帖（当前为预留/Mock 接口）',
            commands: ['资讯', '公告'],
        },
        {
            title: '订阅资讯推送',
            desc: '群管理员开启/关闭定时资讯推送（受礼貌抓取间隔与退避控制）',
            commands: ['资讯订阅'],
            adminOnly: true,
        },
    ],
});
const pushedNewsIds = new Set();
export class News extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]News',
            dsc: '星布谷地米游社公告/攻略/热帖推送（预留适配）',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'news', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*资讯订阅$`,
                    fnc: 'toggleNewsSub',
                },
                {
                    reg: `${rulePrefix}\\s*(资讯|公告|热帖)$`,
                    fnc: 'queryNews',
                },
            ],
        });
        const subCfg = settings.getConfig('subscribe');
        this.task = [
            {
                name: 'Planet-Plugin米游社资讯检查',
                cron: subCfg?.newsCron || '0 0/30 * * * ?',
                fnc: () => this.pushLatestNews(),
            },
        ];
    }
    async queryNews() {
        const res = await sourceManager.queryFirst('news', (adapter, ctx) => adapter.getNews?.(ctx));
        const list = (res.data || []).slice(0, 5);
        if (!list.length) {
            await this.reply('暂未获取到最新资讯（米游社接口预留中）。');
            return true;
        }
        const kindLabel = {
            official: '官方公告',
            guide: '精品攻略',
            hot: '社区热帖',
        };
        const fallback = [
            `【星布谷地资讯速递】（来源：${res.meta.sourceName}${res.meta.isMock ? ' · 预留Mock' : ''}）`,
            ...list.map(n => `▸ [${kindLabel[n.kind] || '资讯'}] ${n.title}\n  摘要：${n.summary}\n  链接：${n.url}（${n.origin} · ${formatShortTime(n.publishedAt)}）`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'PLANET NEWS',
            title: '星布谷地公告与社区资讯',
            subtitle: '来源：米游社 planet 版区（当前接口预留，支持一键替换真实 Client）',
            sourceLabel: `${res.meta.sourceName}${res.meta.isMock ? '（Mock）' : ''}`,
            isMock: res.meta.isMock,
            sections: list.map(n => ({
                title: n.title,
                badge: kindLabel[n.kind] || '资讯',
                badgeType: n.kind === 'official' ? 'gold' : 'mint',
                rows: [
                    { label: '摘要', value: n.summary },
                    { label: '来源标注', value: `${n.origin} · ${formatShortTime(n.publishedAt)}` },
                    { label: '原文链接', value: n.url },
                ],
            })),
        }, fallback);
    }
    async toggleNewsSub() {
        if (!this.e.isGroup) {
            await this.reply('资讯订阅仅支持在群聊中设置。');
            return true;
        }
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅群管理员或 Bot 主人可开关资讯推送。');
            return true;
        }
        const gid = String(this.e.group_id);
        const groups = settings.getConfig('subscribe').newsGroups || [];
        if (groups.includes(gid)) {
            settings.removeArrayleConfig('subscribe', 'newsGroups', gid);
            await this.reply('已关闭本群星布谷地资讯定时推送。');
        }
        else {
            settings.addArrayleConfig('subscribe', 'newsGroups', gid);
            await this.reply('已开启本群星布谷地资讯定时推送（官方公告优先推送）。');
        }
        return true;
    }
    async pushLatestNews() {
        const groups = settings.getConfig('subscribe').newsGroups || [];
        if (!groups.length || typeof Bot === 'undefined')
            return;
        const res = await sourceManager.queryFirst('news', (adapter, ctx) => adapter.getNews?.(ctx));
        const items = (res.data || []).sort((a, b) => (a.kind === 'official' ? -1 : b.kind === 'official' ? 1 : 0));
        const fresh = items.find(n => !pushedNewsIds.has(n.id));
        if (!fresh)
            return;
        pushedNewsIds.add(fresh.id);
        const msg = [
            `【星布谷地资讯推送 · ${fresh.origin}】`,
            fresh.title,
            fresh.summary,
            `原文链接：${fresh.url}`,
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
//# sourceMappingURL=news.js.map