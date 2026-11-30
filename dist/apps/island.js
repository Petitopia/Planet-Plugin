import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getAllIslands, planIslandRoute } from '../model/catalog.js';
import { fuzzySearch } from '../utils/fuzzy.js';
registerHelpModule({
    id: 'island',
    title: '星屿与特产反查',
    icon: '🪐',
    priority: 55,
    items: [
        {
            title: '星屿特产查询',
            desc: '查看全星海星屿列表或单屿特产、解锁条件与耗电排序参考',
            commands: ['星屿', '星屿 <名字>'],
        },
        {
            title: '特产反查星屿',
            desc: '输入一种或多种特产/材料名，反查产出对应特产的星屿及耗电参考',
            commands: ['星屿 特产 <材料1> [材料2]', '星屿 反查 <材料>'],
        },
    ],
});
export class Island extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Island',
            dsc: '星布谷地星屿特产与特产反查',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'island', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*星屿\\s+(?:特产|反查|规划)\\s+(.+)$`,
                    fnc: 'findBySpecialty',
                },
                {
                    reg: `${rulePrefix}\\s*星屿(?:\\s+(.+))?$`,
                    fnc: 'queryIsland',
                },
            ],
        });
    }
    async findBySpecialty() {
        const raw = this.parseMsgPrefix();
        const match = /^星屿\s+(?:特产|反查|规划)\s+(.+)$/.exec(raw);
        const mats = (match?.[1] || '')
            .split(/[\s,，、]+/)
            .map(s => s.trim())
            .filter(Boolean);
        if (!mats.length) {
            await this.reply('请提供至少 1 个目标特产/材料名，例：p星屿 特产 竹笋 银杏木');
            return true;
        }
        const { plan, uniqueIslands, meta } = await planIslandRoute(mats);
        const fallback = [
            `【特产反查星屿】目标：${mats.join('、')}`,
            ...plan.map(p => p.islands.length
                ? `▸ ${p.material} → ${p.islands.map(i => `${i.name}(${i.galaxy}/${i.batteryCost})`).join('、')}`
                : `▸ ${p.material} → 暂未在星屿特产表命中（可能为主岛采集或未收录）`),
            uniqueIslands.length
                ? `\n可采集星屿汇总：${uniqueIslands.map(i => i.name).join('、')}`
                : '',
        ]
            .filter(Boolean)
            .join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'SPECIALTY LOOKUP',
            title: '特产反查星屿',
            subtitle: `目标特产：${mats.join(' / ')}`,
            sourceLabel: meta.sourceName,
            sections: [
                {
                    title: '特产对应星屿',
                    badge: '反查',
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
                            title: '可采集星屿汇总',
                            badge: `${uniqueIslands.length} 处`,
                            badgeType: 'gold',
                            rows: uniqueIslands.map(isl => ({
                                label: `${isl.name}（${isl.galaxy}星海）`,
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
                const { plan } = await planIslandRoute([query]);
                const hitIslands = plan[0]?.islands || [];
                if (hitIslands.length) {
                    list = hitIslands;
                }
                else {
                    await this.reply(`未找到星屿或特产「${query}」。已有星屿：${topSuggestions.map(s => s.name).join('、')}`);
                    return true;
                }
            }
        }
        const fallback = [
            '【星布谷地星屿特产一览】',
            ...list.map(i => `▸ ${i.name} [${i.galaxy}星海 | 耗电:${i.batteryCost} | 推荐度:${i.priority}]\n  特产：${i.specialties.join('、')}\n  解锁：${i.unlock}\n  来源：${i.source}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'STARSEA ISLANDS',
            title: query ? `星屿详情 · ${list[0].name}` : '星海旅行星屿特产总览',
            subtitle: '发送「p星屿 特产 竹笋 龙血木」按特产反查对应星屿',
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