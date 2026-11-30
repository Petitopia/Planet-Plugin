import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getAllIslands, planIslandRoute } from '../model/catalog.js';
import { fuzzySearch } from '../utils/fuzzy.js';
registerHelpModule({
    id: 'island',
    title: '星屿与星海旅行',
    icon: '🪐',
    priority: 55,
    items: [
        {
            title: '星屿特产查询',
            desc: '查看全星海星屿列表或单屿特产、解锁条件与耗电排序参考',
            commands: ['星屿', '星屿 <名字>'],
        },
        {
            title: '材料航线规划',
            desc: '输入多种目标材料，智能规划需要前往的星屿组合',
            commands: ['星屿 规划 <材料1> <材料2>'],
        },
    ],
});
export class Island extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Island',
            dsc: '星布谷地星屿特产与星海旅行规划',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'island', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*星屿\\s+规划\\s+(.+)$`,
                    fnc: 'planRoute',
                },
                {
                    reg: `${rulePrefix}\\s*星屿(?:\\s+(.+))?$`,
                    fnc: 'queryIsland',
                },
            ],
        });
    }
    async planRoute() {
        const raw = this.parseMsgPrefix();
        const match = /^星屿\s+规划\s+(.+)$/.exec(raw);
        const mats = (match?.[1] || '')
            .split(/[\s,，、]+/)
            .map(s => s.trim())
            .filter(Boolean);
        if (!mats.length) {
            await this.reply('请提供至少 1 个目标材料名，例：p星屿 规划 竹笋 银杏木');
            return true;
        }
        const { plan, uniqueIslands, meta } = await planIslandRoute(mats);
        const fallback = [
            `【星海旅行材料规划】目标：${mats.join('、')}`,
            ...plan.map(p => p.islands.length
                ? `▸ ${p.material} → ${p.islands.map(i => `${i.name}(${i.galaxy}/${i.batteryCost})`).join('、')}`
                : `▸ ${p.material} → 暂未在星屿特产表命中（可能为主岛采集或未收录）`),
            uniqueIslands.length
                ? `\n推荐登岛汇总：${uniqueIslands.map(i => i.name).join(' → ')}`
                : '',
        ].filter(Boolean).join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'ROUTE PLANNER',
            title: '星海材料航线规划',
            subtitle: `目标材料：${mats.join(' / ')}`,
            sourceLabel: meta.sourceName,
            sections: [
                {
                    title: '材料对应星屿',
                    badge: '规划',
                    badgeType: 'mint',
                    rows: plan.map(p => ({
                        label: p.material,
                        value: p.islands.length
                            ? p.islands.map(i => `${i.name}（${i.galaxy}星海 · 耗电${i.batteryCost}）`).join('；')
                            : '暂无星屿特产匹配记录',
                    })),
                },
                ...(uniqueIslands.length
                    ? [
                        {
                            title: '建议顺路航线',
                            badge: `${uniqueIslands.length} 站`,
                            badgeType: 'gold',
                            rows: uniqueIslands.map((isl, idx) => ({
                                label: `第 ${idx + 1} 站 · ${isl.name}`,
                                value: `特产：${isl.specialties.join('、')} | 耗电：${isl.batteryCost}`,
                            })),
                        },
                    ]
                    : []),
            ],
            notice: '说明：具体电池绝对数值随版本与航线动态变化，仅提供低/中/高相对耗电排序。',
        }, fallback);
    }
    async queryIsland() {
        const raw = this.parseMsgPrefix();
        const query = raw.replace(/^星屿\s*/, '').trim();
        const res = await getAllIslands();
        const all = res.data || [];
        let list = all;
        if (query) {
            const { exact, fuzzy, topSuggestions } = fuzzySearch(all, query, 5);
            list = exact.length ? exact : fuzzy;
            if (!list.length) {
                await this.reply(`未找到星屿「${query}」。已有星屿：${topSuggestions.map(s => s.name).join('、')}`);
                return true;
            }
        }
        const fallback = [
            '【星布谷地星屿特产一览】',
            ...list.map(i => `▸ ${i.name} [${i.galaxy}星海 | 耗电:${i.batteryCost} | 推荐度:${i.priority}]\n  特产：${i.specialties.join('、')}\n  解锁：${i.unlock}\n  来源：${i.source}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'STARSEA ISLANDS',
            title: query ? `星屿详情 · ${list[0].name}` : '星海旅行星屿特产总览',
            subtitle: '发送「p星屿 规划 竹笋 龙血木」获取多材料合集路线',
            sourceLabel: res.meta.sourceName,
            sections: list.map(i => ({
                title: `${i.name}（${i.galaxy}星海）`,
                badge: i.priority,
                badgeType: 'gold',
                rows: [
                    { label: '特产资源', value: i.specialties.join('、') },
                    { label: '耗电参考', value: i.batteryCost },
                    { label: '解锁条件', value: i.unlock },
                    { label: '数据来源', value: i.source },
                ],
            })),
        }, fallback);
    }
}
//# sourceMappingURL=island.js.map