import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
import { submitGiantRanking } from '../model/community.js';
import { resolveAlias } from '../utils/fuzzy.js';
registerHelpModule({
    id: 'ranking',
    title: '巨物排行榜',
    icon: '🏆',
    priority: 45,
    items: [
        {
            title: '查询巨物榜',
            desc: '查看全站巨物总榜或指定物种榜单（按尺寸降序）',
            commands: ['排行', '排行 <物种名>'],
        },
        {
            title: '提交巨物记录',
            desc: '提交鱼类/海洋生物尺寸（cm）与捕获次数（需附带游戏截图），同人同物种保留最大值',
            commands: ['排行 提交 <物种名> <尺寸> <捕获次数>（附图片）'],
            needBind: true,
        },
    ],
});
export class Ranking extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Ranking',
            dsc: '星布谷地巨物排行榜',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'ranking', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*排行\\s+提交\\s+(\\S+)\\s+(\\d+(?:\\.\\d+)?)(?:\\s+(\\d+))?$`,
                    fnc: 'submitRecord',
                },
                {
                    reg: `${rulePrefix}\\s*排行(?:\\s+(\\S+))?$`,
                    fnc: 'queryRanking',
                },
            ],
        });
    }
    async submitRecord() {
        const bind = await this.requireBind();
        if (!bind)
            return true;
        const images = this.extractImages();
        if (!images.length) {
            await this.reply('提交巨物记录需附带游戏内截图图片！请发送图片并附带指令：p排行 提交 <物种名> <尺寸> <捕获次数>');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^排行\s+提交\s+(\S+)\s+(\d+(?:\.\d+)?)(?:\s+(\d+))?$/.exec(raw);
        const species = match?.[1] || '';
        const sizeCm = Number(match?.[2] || 0);
        if (!match?.[3]) {
            await this.reply('请填写捕获次数（例：p排行 提交 草鱼 65.5 3，并附带截图）');
            return true;
        }
        const catchCount = Number(match[3]);
        if (!Number.isInteger(catchCount) || catchCount < 1) {
            await this.reply('捕获次数需为大于等于 1 的整数（例：p排行 提交 草鱼 65.5 3）');
            return true;
        }
        const actorName = this.e.sender?.card || this.e.sender?.nickname || bind.nickname || `UID:${bind.uid}`;
        const res = await submitGiantRanking({
            rawSpecies: species,
            sizeCm,
            catchCount,
            imageUrl: images[0],
            actorQq: String(this.e.user_id),
            actorName,
            groupId: this.e.group_id ? String(this.e.group_id) : undefined,
        });
        await this.reply(res.message);
        return true;
    }
    async queryRanking() {
        const raw = this.parseMsgPrefix();
        const match = /^排行(?:\s+(\S+))?$/.exec(raw);
        const species = match?.[1] ? resolveAlias(match[1]) : undefined;
        const res = await sourceManager.queryFirst('ranking', (adapter, ctx) => adapter.getRankings?.(species, ctx));
        const entries = (res.data || [])
            .filter(e => e.status === 'approved')
            .sort((a, b) => b.sizeCm - a.sizeCm)
            .slice(0, 12);
        if (!entries.length) {
            await this.reply(species
                ? `暂无「${species}」的上榜记录。发送「p排行 提交 ${species} <尺寸> <捕获次数>」并附带截图抢占榜首！`
                : '当前暂无巨物排行记录。');
            return true;
        }
        const title = species ? `${species} · 巨物排行榜` : '星布谷地巨物总榜';
        const fallback = [
            `【${title}】（来源：${res.meta.sourceName}${res.meta.isMock ? ' · Mock' : ''}）`,
            ...entries.map((e, i) => `#${i + 1} ${e.species} [${e.category}] — ${e.sizeCm} cm（捕获 ${e.catchCount ?? 1} 次 · ${e.playerName}）`),
            '\n提交记录：p排行 提交 <物种名> <尺寸> <捕获次数>（需附图片）',
        ].join('\n');
        return this.replyRender('ranking/index.html', {
            title,
            subtitle: '按尺寸（cm）降序 · 同玩家同物种仅保留最大尺寸记录',
            entries,
            sourceLabel: `${res.meta.sourceName}${res.meta.isMock ? '（Mock）' : ''}`,
            isMock: res.meta.isMock,
        }, fallback);
    }
}
//# sourceMappingURL=ranking.js.map