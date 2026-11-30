import _ from 'lodash';
import { formatShortTime, rulePrefix } from '../lib/common.js';
import { PlanetButtons } from '../lib/buttons.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { isOfficialPlanetUrl } from '../lib/safety.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
import { publishInviteCode } from '../model/community.js';
registerHelpModule({
    id: 'community',
    title: '星谷社区',
    icon: '🌌',
    priority: 40,
    items: [
        {
            title: '邀请码互助',
            desc: '获取可用官方链接邀请码，或发布/管理自己的邀请码',
            commands: ['邀请码', '邀请码 发布 <shareCode>'],
            needBind: true,
        },
    ],
});
export class Invite extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Invite',
            dsc: '星布谷地邀请码发布与分享',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'invite', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*邀请码\\s+发布(?:\\s+(\\S+))?$`,
                    fnc: 'publish',
                },
                {
                    reg: `${rulePrefix}\\s*邀请码\\s+(下架|删除)\\s+(\\S+)$`,
                    fnc: 'remove',
                },
                {
                    reg: `${rulePrefix}\\s*邀请码\\s+置顶\\s+(\\S+)$`,
                    fnc: 'pin',
                },
                {
                    reg: `${rulePrefix}\\s*邀请码$`,
                    fnc: 'list',
                },
            ],
        });
    }
    async publish() {
        const bind = await this.requireBind();
        if (!bind)
            return true;
        const raw = this.parseMsgPrefix();
        const match = /^邀请码\s+发布(?:\s+(\S+))?$/.exec(raw);
        const code = (match?.[1] || bind.starCode || '').trim();
        if (!code) {
            await this.reply('请提供邀请码（例：p邀请码 发布 AB12CD34），或先使用「p绑定星空码 <码>」绑定后免输入发布。');
            return true;
        }
        const actorName = this.e.sender?.card || this.e.sender?.nickname || bind.nickname || `UID:${bind.uid}`;
        const res = await publishInviteCode({
            code,
            actorQq: String(this.e.user_id),
            actorName,
            groupId: this.e.group_id ? String(this.e.group_id) : undefined,
        });
        if (!res.ok || !res.invite) {
            await this.reply(res.message);
            return true;
        }
        const buttons = new PlanetButtons(this.e).revoke('下架该邀请码', `邀请码 下架 ${res.invite.code}`);
        return this.replyRender('card/index.html', {
            enTitle: 'INVITE CODE',
            title: '邀请码上架成功',
            subtitle: `shareCode：${res.invite.code}`,
            sourceLabel: res.meta?.sourceName || '社区数据源',
            isMock: res.meta?.isMock,
            sections: [
                {
                    title: '邀请码卡片',
                    badge: '已校验官方域名',
                    badgeType: 'mint',
                    rows: [
                        { label: '邀请码', value: res.invite.code },
                        { label: '官方跳转', value: res.invite.url },
                        { label: '发布人', value: `${res.invite.authorName}（UID ${bind.uid}）` },
                    ],
                },
            ],
            notice: '仅支持官方 planet.mihoyo.com / mhyurl.cn 链接，严禁第三方跳转。',
        }, res.message, buttons);
    }
    async remove() {
        const raw = this.parseMsgPrefix();
        const match = /^邀请码\s+(?:下架|删除)\s+(\S+)$/.exec(raw);
        const codeOrId = match?.[1] || '';
        const isAdmin = this.isGroupAdminOrMaster();
        const actorQq = String(this.e.user_id);
        const res = await sourceManager.mutate('invites', (adapter, ctx) => adapter.removeInvite?.(codeOrId, actorQq, isAdmin, ctx));
        if (!res.ok || !res.data?.ok) {
            await this.reply(res.data?.reason || res.error || `下架失败：未找到 ${codeOrId}`);
            return true;
        }
        await this.reply(`已下架邀请码 ${codeOrId.toUpperCase()}。`);
        return true;
    }
    async pin() {
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('仅管理员可置顶邀请码。');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^邀请码\s+置顶\s+(\S+)$/.exec(raw);
        const codeOrId = match?.[1] || '';
        const res = await sourceManager.mutate('invites', (adapter, ctx) => adapter.pinInvite?.(codeOrId, ctx));
        if (!res.ok || !res.data?.ok) {
            await this.reply(res.data?.reason || res.error || `置顶失败：未找到 ${codeOrId}`);
            return true;
        }
        await this.reply(`已置顶邀请码 ${codeOrId.toUpperCase()}。`);
        return true;
    }
    async list() {
        const res = await sourceManager.queryFirst('invites', (adapter, ctx) => adapter.getInvites?.(ctx));
        const validList = (res.data || [])
            .filter(i => i.status === 'active' && isOfficialPlanetUrl(i.url))
            .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt.localeCompare(a.createdAt));
        if (!validList.length) {
            await this.reply('当前暂无可用邀请码。发送「p邀请码 发布 <shareCode>」即可分享你的邀请码！');
            return true;
        }
        const top = validList.slice(0, 6);
        const fallback = [
            `【星布谷地可用邀请码】（来源：${res.meta.sourceName}${res.meta.isMock ? ' · Mock' : ''}）`,
            ...top.map(i => `▸ ${i.pinned ? '[置顶] ' : ''}${i.code}  (${i.authorName} · ${formatShortTime(i.createdAt)})\n  官方链接：${i.url}`),
            '\n上架：p邀请码 发布 <shareCode>',
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'INVITE SHARE',
            title: '星空邀请码互助池',
            subtitle: `展示最新 ${top.length} 条（仅保留官方跳转链接）`,
            sourceLabel: `${res.meta.sourceName}${res.meta.isMock ? '（Mock）' : ''}`,
            isMock: res.meta.isMock,
            sections: top.map(i => ({
                title: `邀请码：${i.code}`,
                badge: i.pinned ? '置顶' : '有效',
                badgeType: i.pinned ? 'gold' : 'mint',
                rows: [
                    { label: '官方链接', value: i.url },
                    { label: '分享人', value: `${i.authorName} · ${formatShortTime(i.createdAt)}` },
                ],
            })),
            notice: '请点击官方域名链接参与活动，谨防非官方仿冒站点。',
        }, fallback);
    }
}
//# sourceMappingURL=invite.js.map