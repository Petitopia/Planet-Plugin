import _ from 'lodash';
import { formatShortTime, rulePrefix, shortId } from '../lib/common.js';
import { PlanetButtons } from '../lib/buttons.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { moderateText } from '../lib/safety.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { readJson, writeJson } from '../lib/storage.js';
registerHelpModule({
    id: 'wish',
    title: '星念寄念柜',
    icon: '☁️',
    priority: 85,
    items: [
        {
            title: '投递星念',
            desc: '写下一段星念投入星海（全量安全审核+每日限频+禁止联系方式）',
            commands: ['寄念 <内容>'],
        },
        {
            title: '拾取/回应星念',
            desc: '随机拾取一条他人星念，或对指定编号星念写下回信',
            commands: ['星念', '星念 回应 <编号> <内容>'],
        },
    ],
});
export class Wish extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Wish',
            dsc: '星布谷地寄念柜星念互动',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'wish', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*寄念\\s+(.+)$`,
                    fnc: 'dropWish',
                },
                {
                    reg: `${rulePrefix}\\s*星念\\s+回应\\s+(\\S+)\\s+(.+)$`,
                    fnc: 'replyWish',
                },
                {
                    reg: `${rulePrefix}\\s*星念\\s+审核\\s+(\\S+)\\s+(通过|删除)$`,
                    fnc: 'reviewWish',
                },
                {
                    reg: `${rulePrefix}\\s*星念$`,
                    fnc: 'pickWish',
                },
            ],
        });
    }
    async dropWish() {
        const raw = this.parseMsgPrefix();
        const match = /^寄念\s+(.+)$/.exec(raw);
        const content = (match?.[1] || '').trim();
        if (content.length > 200) {
            await this.reply('星念内容请控制在 200 字以内。');
            return true;
        }
        const mod = moderateText(content, { blockContacts: true });
        if (!mod.allowed) {
            await this.reply(mod.reason || '星念包含不允许的内容');
            return true;
        }
        const qq = String(this.e.user_id);
        const wishes = readJson('wishes.json', []);
        const today = new Date().toISOString().slice(0, 10);
        const dailyLimit = settings.getConfig('config')?.safety?.wishDailyLimit ?? 5;
        const todayCount = wishes.filter(w => w.authorQq === qq && w.createdAt.startsWith(today)).length;
        if (todayCount >= dailyLimit) {
            await this.reply(`今日投递星念已达上限（${dailyLimit} 条），明天再来星海写信吧~`);
            return true;
        }
        const note = {
            id: shortId('ws'),
            content,
            authorQq: qq,
            authorNickname: this.e.sender?.card || this.e.sender?.nickname || '匿名旅人',
            anonymous: true,
            status: mod.reviewRequired ? 'pending_review' : 'approved',
            createdAt: new Date().toISOString(),
            replies: [],
        };
        wishes.unshift(note);
        writeJson('wishes.json', wishes);
        await this.reply(note.status === 'pending_review'
            ? `你的星念已投递并进入人工审核（编号：${note.id}），通过后将漂流到星海。`
            : `星念已存入寄念柜（编号：${note.id}），说不定哪天会被有缘人拾起~`);
        return true;
    }
    async replyWish() {
        const raw = this.parseMsgPrefix();
        const match = /^星念\s+回应\s+(\S+)\s+(.+)$/.exec(raw);
        const id = match?.[1] || '';
        const replyContent = (match?.[2] || '').trim();
        const mod = moderateText(replyContent, { blockContacts: true });
        if (!mod.allowed || mod.reviewRequired) {
            await this.reply(mod.reason || '回信包含受限内容，未能发出');
            return true;
        }
        const wishes = readJson('wishes.json', []);
        const target = wishes.find(w => w.id === id);
        if (!target) {
            await this.reply(`未找到编号为 ${id} 的星念。`);
            return true;
        }
        target.replies.push({
            id: shortId('wr'),
            content: replyContent,
            authorQq: String(this.e.user_id),
            createdAt: new Date().toISOString(),
        });
        writeJson('wishes.json', wishes);
        await this.reply(`已为星念 ${id} 写下回信！`);
        return true;
    }
    async reviewWish() {
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('仅管理员可审核或清理星念。');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^星念\s+审核\s+(\S+)\s+(通过|删除)$/.exec(raw);
        const id = match?.[1] || '';
        const op = match?.[2] || '通过';
        const wishes = readJson('wishes.json', []);
        const idx = wishes.findIndex(w => w.id === id);
        if (idx < 0) {
            await this.reply(`未找到星念 ${id}`);
            return true;
        }
        if (op === '删除') {
            wishes.splice(idx, 1);
            writeJson('wishes.json', wishes);
            await this.reply(`已删除星念 ${id}。`);
            return true;
        }
        wishes[idx].status = 'approved';
        writeJson('wishes.json', wishes);
        await this.reply(`已审核通过星念 ${id}。`);
        return true;
    }
    async pickWish() {
        const wishes = readJson('wishes.json', []).filter(w => w.status === 'approved');
        const pool = wishes.length
            ? wishes
            : [
                {
                    id: 'ws_seed',
                    content: '希望公测那天，能在自己的小星球上养一片会发光的云。',
                    authorQq: '0',
                    authorNickname: '星海旅人',
                    anonymous: true,
                    status: 'approved',
                    createdAt: '2026-11-29T12:00:00+08:00',
                    replies: [],
                },
            ];
        const picked = pool[Math.floor(Math.random() * pool.length)];
        const buttons = new PlanetButtons(this.e).quickActions([
            { text: '再抽一条星念', command: '星念' },
        ]);
        const fallback = [
            `【寄念柜 · 拾取到的星念 (${picked.id})】`,
            `“${picked.content}”`,
            `—— 来自匿名星友 · ${formatShortTime(picked.createdAt)}`,
            ...(picked.replies.length
                ? [`\n回信(${picked.replies.length})：${picked.replies.map(r => r.content).join(' | ')}`]
                : []),
            `\n回应指令：p星念 回应 ${picked.id} <你的回信>`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'WISH BOTTLE',
            title: '寄念柜漂流星念',
            subtitle: `编号：${picked.id} · 已脱敏隐私保护`,
            sourceLabel: '本地寄念柜',
            sections: [
                {
                    title: '星念正文',
                    badge: '匿名漂流',
                    badgeType: 'mint',
                    rows: [
                        { label: '内容', value: picked.content },
                        { label: '投递时间', value: formatShortTime(picked.createdAt) },
                        ...(picked.replies.length
                            ? picked.replies.map((r, i) => ({
                                label: `回信 ${i + 1}`,
                                value: r.content,
                            }))
                            : [{ label: '暂无回信', value: `发送「p星念 回应 ${picked.id} <内容>」回应 TA` }]),
                    ],
                },
            ],
        }, fallback, buttons);
    }
}
//# sourceMappingURL=wish.js.map