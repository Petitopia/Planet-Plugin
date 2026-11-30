import _ from 'lodash';
import { formatShortTime, rulePrefix } from '../lib/common.js';
import { PlanetButtons } from '../lib/buttons.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
import { publishTeamPost } from '../model/community.js';
registerHelpModule({
    id: 'community',
    title: '星谷社区',
    icon: '🌌',
    priority: 40,
    items: [
        {
            title: '组队与交友',
            desc: '查看或发布联机/交友需求（发布需绑定 UID）',
            commands: ['组队', '交友', '组队 发布 <说明>'],
            needBind: true,
        },
    ],
});
export class Team extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Team',
            dsc: '星布谷地组队与交友桥接',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'team', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(?:组队|交友)\\s+发布\\s+(.+)$`,
                    fnc: 'publish',
                },
                {
                    reg: `${rulePrefix}\\s*(?:组队|交友)\\s+(完成|关闭|删除)\\s+(\\S+)$`,
                    fnc: 'closeOrDelete',
                },
                {
                    reg: `${rulePrefix}\\s*(?:组队|交友)(?:\\s+(\\d+))?$`,
                    fnc: 'listPosts',
                },
            ],
        });
    }
    async publish() {
        const bind = await this.requireBind();
        if (!bind)
            return true;
        const raw = this.parseMsgPrefix();
        const match = /^(?:组队|交友)\s+发布\s+(.+)$/.exec(raw);
        const content = (match?.[1] || '').trim();
        const actorName = this.e.sender?.card || this.e.sender?.nickname || bind.nickname || `UID:${bind.uid}`;
        const res = await publishTeamPost({
            content,
            actorQq: String(this.e.user_id),
            actorName,
            planetCode: bind.starCode,
            groupId: this.e.group_id ? String(this.e.group_id) : undefined,
        });
        if (!res.ok || !res.post) {
            await this.reply(res.message);
            return true;
        }
        const buttons = new PlanetButtons(this.e).revoke('撤销该组队', `组队 完成 ${res.post.id}`);
        const fallback = `${res.message}\n内容：${res.post.content}\n发布人：${res.post.authorName}（UID ${bind.uid}${res.post.planetCode ? ` | 星空码 ${res.post.planetCode}` : ''}）`;
        return this.replyRender('card/index.html', {
            enTitle: 'TEAM UP',
            title: '组队/交友发布反馈',
            subtitle: `编号：${res.post.id}`,
            sourceLabel: res.meta?.sourceName || '社区数据源',
            isMock: res.meta?.isMock,
            sections: [
                {
                    title: res.post.status === 'pending_review' ? '已进入人工审核队列' : '已上架展示',
                    badge: res.post.status === 'pending_review' ? '待审核' : '招募中',
                    badgeType: res.post.status === 'pending_review' ? 'warn' : 'mint',
                    rows: [
                        { label: '编号', value: res.post.id },
                        { label: '发布人', value: `${res.post.authorName}（UID ${bind.uid}）` },
                        ...(res.post.planetCode ? [{ label: '星空码', value: res.post.planetCode }] : []),
                        { label: '说明', value: res.post.content },
                        { label: '时间', value: formatShortTime(res.post.createdAt) },
                    ],
                },
            ],
            notice: `完成后可发送「p组队 完成 ${res.post.id}」关闭招募。`,
        }, fallback, buttons);
    }
    async closeOrDelete() {
        const raw = this.parseMsgPrefix();
        const match = /^(?:组队|交友)\s+(完成|关闭|删除)\s+(\S+)$/.exec(raw);
        const action = match?.[1] || '完成';
        const id = match?.[2] || '';
        const isAdmin = this.isGroupAdminOrMaster();
        if (action === '删除' && !isAdmin) {
            await this.reply('仅管理员可使用「删除」指令；本人请使用「p组队 完成 <编号>」。');
            return true;
        }
        const actorQq = String(this.e.user_id);
        const res = await sourceManager.mutate('team', (adapter, ctx) => adapter.closeTeamPost?.(id, actorQq, isAdmin, ctx));
        if (!res.ok || !res.data?.ok) {
            await this.reply(res.data?.reason || res.error || `关闭失败：未找到编号 ${id}`);
            return true;
        }
        await this.reply(`已${action}组队/交友记录（编号：${id}）。`);
        return true;
    }
    async listPosts() {
        const raw = this.parseMsgPrefix();
        const pageMatch = /^(?:组队|交友)(?:\s+(\d+))?$/.exec(raw);
        const page = Math.max(1, Number(pageMatch?.[1] || 1));
        const pageSize = 5;
        const res = await sourceManager.queryFirst('team', (adapter, ctx) => adapter.getTeamPosts?.(ctx));
        const openPosts = (res.data || []).filter(p => p.status === 'open');
        if (!openPosts.length) {
            await this.reply('当前暂无招募中的组队/交友信息。发送「p组队 发布 <说明>」即可发布！');
            return true;
        }
        const totalPages = Math.max(1, Math.ceil(openPosts.length / pageSize));
        const safePage = Math.min(page, totalPages);
        const slice = openPosts.slice((safePage - 1) * pageSize, safePage * pageSize);
        const fallback = [
            `【组队与交友列表】第 ${safePage}/${totalPages} 页（来源：${res.meta.sourceName}${res.meta.isMock ? ' · Mock' : ''}）`,
            ...slice.map(p => `▸ [${p.id}] ${p.content}\n  发布人：${p.authorName}${p.planetCode ? ` | 房间：${p.planetCode}` : ''} | ${formatShortTime(p.createdAt)}`),
            '\n发布：p组队 发布 <说明> ｜ 关闭：p组队 完成 <编号>',
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'TEAM & FRIENDS',
            title: '星谷组队与交友大厅',
            subtitle: `第 ${safePage} / ${totalPages} 页 · 共 ${openPosts.length} 条招募中`,
            sourceLabel: `${res.meta.sourceName}${res.meta.isMock ? '（Mock）' : ''}`,
            isMock: res.meta.isMock,
            sections: slice.map(p => ({
                title: p.title || '组队/交友',
                badge: p.type === 'friend' ? '交友' : '组队',
                badgeType: p.type === 'friend' ? 'gold' : 'mint',
                rows: [
                    { label: '编号', value: p.id },
                    { label: '说明', value: p.content },
                    ...(p.planetCode ? [{ label: '星空码', value: p.planetCode }] : []),
                    { label: '发布人', value: `${p.authorName} · ${formatShortTime(p.createdAt)}` },
                ],
            })),
            notice: '发布：p组队 发布 <说明>（需先 p绑定 <UID>）',
        }, fallback);
    }
}
//# sourceMappingURL=team.js.map