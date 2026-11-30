import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getAllItems, ITEM_CATEGORIES } from '../model/catalog.js';
import { getCollectProgress, saveCollectProgress } from '../model/community.js';
import { resolveAlias } from '../utils/fuzzy.js';
registerHelpModule({
    id: 'collect',
    title: '收集进度',
    icon: '✅',
    priority: 80,
    items: [
        {
            title: '图鉴收集打卡',
            desc: '标记或撤销已收集物品，支持类别过滤与文本清单导出',
            commands: ['收集 打卡 <物品名>', '收集 撤销 <物品名>', '收集 进度', '收集 <类别>', '收集 导出'],
        },
    ],
});
export class Collect extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Collect',
            dsc: '星布谷地收集进度打卡',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'collect', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*收集\\s+(打卡|标记)\\s+(.+)$`,
                    fnc: 'markCollected',
                },
                {
                    reg: `${rulePrefix}\\s*收集\\s+(撤销|取消)\\s+(.+)$`,
                    fnc: 'unmarkCollected',
                },
                {
                    reg: `${rulePrefix}\\s*收集\\s+导出$`,
                    fnc: 'exportText',
                },
                {
                    reg: `${rulePrefix}\\s*收集(?:\\s+(.*))?$`,
                    fnc: 'viewProgress',
                },
            ],
        });
    }
    async markCollected() {
        const raw = this.parseMsgPrefix();
        const match = /^收集\s+(?:打卡|标记)\s+(.+)$/.exec(raw);
        const query = resolveAlias((match?.[1] || '').trim());
        const itemsRes = await getAllItems();
        const pool = itemsRes.data || [];
        const hit = pool.find(i => i.name.toLowerCase() === query.toLowerCase() || i.aliases.some(a => a.toLowerCase() === query.toLowerCase()));
        if (!hit) {
            const sug = pool.filter(i => i.name.includes(query)).slice(0, 3).map(i => i.name);
            await this.reply(`物品池未找到「${query}」。${sug.length ? `候选：${sug.join('、')}` : ''}`);
            return true;
        }
        const qq = String(this.e.user_id);
        const prog = getCollectProgress(qq);
        if (!prog.collectedIds.includes(hit.id)) {
            prog.collectedIds.push(hit.id);
            saveCollectProgress(prog);
        }
        const pct = pool.length ? ((prog.collectedIds.length / pool.length) * 100).toFixed(1) : '0.0';
        await this.reply(`已打卡收集【${hit.name}（${hit.category}）】！当前总进度：${prog.collectedIds.length}/${pool.length}（${pct}%）`);
        return true;
    }
    async unmarkCollected() {
        const raw = this.parseMsgPrefix();
        const match = /^收集\s+(?:撤销|取消)\s+(.+)$/.exec(raw);
        const query = resolveAlias((match?.[1] || '').trim());
        const itemsRes = await getAllItems();
        const pool = itemsRes.data || [];
        const hit = pool.find(i => i.name.toLowerCase() === query.toLowerCase());
        if (!hit) {
            await this.reply(`未在物品池找到「${query}」。`);
            return true;
        }
        const qq = String(this.e.user_id);
        const prog = getCollectProgress(qq);
        prog.collectedIds = prog.collectedIds.filter(id => id !== hit.id);
        saveCollectProgress(prog);
        await this.reply(`已撤销【${hit.name}】的收集打卡。`);
        return true;
    }
    async exportText() {
        const target = await this.resolveTargetQq();
        if (!target.ok)
            return true;
        const itemsRes = await getAllItems();
        const pool = itemsRes.data || [];
        const prog = getCollectProgress(target.qq);
        const collectedSet = new Set(prog.collectedIds);
        const done = pool.filter(i => collectedSet.has(i.id)).map(i => i.name);
        const todo = pool.filter(i => !collectedSet.has(i.id)).map(i => i.name);
        const lines = [
            `【星布谷地收集手帐导出】进度：${done.length}/${pool.length}`,
            `已收集(${done.length})：${done.join('、') || '暂无'}`,
            `未收集(${todo.length})：${todo.slice(0, 30).join('、')}${todo.length > 30 ? ' ...' : ''}`,
        ];
        await this.reply(lines.join('\n'));
        return true;
    }
    async viewProgress() {
        const target = await this.resolveTargetQq();
        if (!target.ok)
            return true;
        const raw = this.parseMsgPrefix();
        const arg = raw.replace(/^收集\s*/, '').trim();
        const itemsRes = await getAllItems();
        const pool = itemsRes.data || [];
        const prog = getCollectProgress(target.qq);
        const collectedSet = new Set(prog.collectedIds);
        if (arg && arg !== '进度' && ITEM_CATEGORIES.includes(arg)) {
            const sub = pool.filter(i => i.category === arg);
            const done = sub.filter(i => collectedSet.has(i.id));
            const todo = sub.filter(i => !collectedSet.has(i.id));
            const pct = sub.length ? ((done.length / sub.length) * 100).toFixed(1) : '0.0';
            const fallback = [
                `【${arg}收集进度】${done.length}/${sub.length}（${pct}%）`,
                `已收集：${done.map(i => i.name).join('、') || '暂无'}`,
                `未收集：${todo.map(i => i.name).join('、') || '全部集齐!'}`,
            ].join('\n');
            return this.replyRender('card/index.html', {
                enTitle: 'COLLECTION',
                title: `${arg}收集手帐`,
                subtitle: `已完成 ${done.length} / ${sub.length}（${pct}%）`,
                sourceLabel: '本地收集存档',
                sections: [
                    {
                        title: '分项明细',
                        badge: `${pct}%`,
                        badgeType: 'mint',
                        rows: [
                            { label: '已收集', value: done.map(i => i.name).join('、') || '暂无' },
                            { label: '未收集', value: todo.map(i => i.name).join('、') || '全部集齐!' },
                        ],
                    },
                ],
            }, fallback);
        }
        const totalPct = pool.length ? ((prog.collectedIds.length / pool.length) * 100).toFixed(1) : '0.0';
        const byCat = ITEM_CATEGORIES.map(cat => {
            const sub = pool.filter(i => i.category === cat);
            const cnt = sub.filter(i => collectedSet.has(i.id)).length;
            return { cat, cnt, total: sub.length };
        }).filter(x => x.total > 0);
        const fallback = [
            `【星布谷地个人收集总进度】${prog.collectedIds.length}/${pool.length}（${totalPct}%）`,
            ...byCat.map(c => `▸ ${c.cat}：${c.cnt}/${c.total}`),
            '\n打卡：p收集 打卡 <物品名> ｜ 导出：p收集 导出',
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'COLLECTION TRACKER',
            title: target.isOther ? '星友收集手帐进度' : '我的收集手帐总览',
            subtitle: `总完成度 ${prog.collectedIds.length} / ${pool.length}（${totalPct}%）`,
            sourceLabel: '本地收集存档（断网可用）',
            sections: [
                {
                    title: '分类统计',
                    badge: `${totalPct}%`,
                    badgeType: 'gold',
                    rows: byCat.map(c => ({
                        label: c.cat,
                        value: `${c.cnt} / ${c.total}（${((c.cnt / c.total) * 100).toFixed(0)}%）`,
                    })),
                },
            ],
            notice: '物品池更新后新增条目将自动计入「未收集」。',
        }, fallback);
    }
}
//# sourceMappingURL=collect.js.map