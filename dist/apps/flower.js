import _ from 'lodash';
import { fuzzyFilter, resolveAlias } from '../utils/fuzzy.js';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getFlowers, getImg } from '../lib/planetData.js';
import { buildFamilyChart } from '../lib/flowerChart.js';
registerHelpModule({
    id: 'codex',
    title: '星谷图鉴',
    icon: '🌸',
    priority: 22,
    items: [{ title: '花卉图鉴', desc: '花卉详情与整族杂交路线；花卉列表查看全部花种的杂交全流程图', commands: ['花卉 <花卉名>', '花卉列表'] }],
});
const fGradeName = (q) => (q === 'S' ? '金色' : q === 'A' ? '紫色' : q === 'B' ? '蓝色' : q === 'C' ? '白色' : (q || '-'));
export class Flower extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Flower', dsc: '花卉详情与杂交路线', event: 'message',
            priority: _.get(settings.getConfig('priority'), 'flower', 62),
            rule: [{ reg: `${rulePrefix}\\s*花卉\\s+(\\S+)$`, fnc: 'flowerDetail' }],
        });
    }
    async renderFlowerDetail(exactFlower, flowers, cross) {
        const chart = buildFamilyChart(exactFlower.family, flowers, cross, exactFlower.name);
        if (!chart) {
            await this.reply('暂无可用的杂交路线数据。');
            return true;
        }
        const fb = [`【花卉 · ${exactFlower.name}】`, `花种：${exactFlower.family || '-'}｜颜色：${(exactFlower.colors || []).join('、') || '-'}｜品质：${fGradeName(exactFlower.grade)}`, `产地：${exactFlower.area || '-'}`].join('\n');
        const attrs = [
            { label: '花种', value: exactFlower.family || '-' },
            { label: '颜色', value: (exactFlower.colors || []).join('、') || '-' },
            { label: '品质', value: fGradeName(exactFlower.grade), grade: exactFlower.grade },
            { label: '产地', value: exactFlower.area || '-' },
        ];
        return this.replyRender('flowerchart/index.html', {
            enTitle: 'FLOWER', title: `花卉 · ${exactFlower.name}`, subtitle: `${exactFlower.family || ''} · 杂交全流程`,
            hero: { img: getImg(exactFlower.name), name: exactFlower.name, sub: `${exactFlower.family || ''}${exactFlower.grade ? ' · ' + fGradeName(exactFlower.grade) : ''}`, attrs },
            charts: [chart],
        }, fb);
    }
    async flowerDetail() {
        const raw = this.parseMsgPrefix();
        const m = /^花卉\s+(\S+)$/.exec(raw);
        const q = (m?.[1] || '').trim();
        if (!q)
            return true;
        const data = getFlowers();
        const flowers = data.flowers || [];
        const cross = data.crossbreed || [];
        const qResolved = resolveAlias(q);
        const exactFlower = flowers.find((f) => f.name === q || f.name === qResolved);
        if (exactFlower) {
            return this.renderFlowerDetail(exactFlower, flowers, cross);
        }
        const families = [...new Set(flowers.map((f) => f.family).filter(Boolean))];
        const exactFamily = families.find((fam) => fam === q || fam === qResolved);
        let targetFamilies = [];
        if (exactFamily) {
            targetFamilies = [exactFamily];
        }
        else {
            const famMatches = fuzzyFilter(families, q, (fam) => fam, 50);
            const flMatches = fuzzyFilter(flowers, q, (f) => f.name, 100);
            if (!famMatches.length && flMatches.length === 1) {
                return this.renderFlowerDetail(flMatches[0], flowers, cross);
            }
            const seen = new Set();
            for (const fam of famMatches) {
                if (fam && !seen.has(fam)) {
                    seen.add(fam);
                    targetFamilies.push(fam);
                }
            }
            for (const fl of flMatches) {
                if (fl?.family && !seen.has(fl.family)) {
                    seen.add(fl.family);
                    targetFamilies.push(fl.family);
                }
            }
        }
        if (!targetFamilies.length) {
            await this.reply(`未找到花卉「${q}」。可发送「p花卉列表」查看全部花卉。`);
            return true;
        }
        const charts = targetFamilies.map((fam) => buildFamilyChart(fam, flowers, cross)).filter(Boolean);
        if (!charts.length) {
            await this.reply('暂无可用的杂交路线数据。');
            return true;
        }
        const isSingle = charts.length === 1;
        const title = isSingle ? `花卉 · ${charts[0].family}` : `花卉 · ${q}`;
        const subtitle = isSingle ? '杂交全流程' : `共匹配 ${charts.length} 个花种 · 杂交全流程`;
        const fb = [`【${title}】`, ...charts.map((c) => `${c.family}：${c.nodes.length} 种`)].join('\n');
        return this.replyRender('flowerchart/index.html', {
            enTitle: 'HYBRID CHART', title, subtitle,
            charts,
        }, fb);
    }
}
//# sourceMappingURL=flower.js.map