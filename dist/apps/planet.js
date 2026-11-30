import _ from 'lodash';
import { formatShortTime, rulePrefix, shortId } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { moderateText } from '../lib/safety.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
registerHelpModule({
    id: 'community',
    title: '星谷社区',
    icon: '🌌',
    priority: 40,
    items: [
        {
            title: '星球工坊分享',
            desc: '查询谷地工坊星球图纸编号，或附预览图分享自己的星球',
            commands: ['星球 [关键词]', '星球 分享 <编号> [说明]'],
            needBind: true,
        },
    ],
});
export class Planet extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Planet',
            dsc: '星布谷地星球编号分享（谷地工坊）',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'planet', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*星球\\s+分享(?:\\s+(.*))?$`,
                    fnc: 'sharePlanet',
                },
                {
                    reg: `${rulePrefix}\\s*星球(?:\\s+(.+))?$`,
                    fnc: 'queryPlanet',
                },
            ],
        });
    }
    async sharePlanet() {
        const bind = await this.requireBind();
        if (!bind)
            return true;
        const images = this.extractImages();
        if (!images.length) {
            await this.reply('分享星球需附带星球预览图片！请发送图片并附带指令：p星球 分享 <编号> [说明]');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^星球\s+分享(?:\s+(.*))?$/.exec(raw);
        const rest = (match?.[1] || '').trim();
        const tokens = rest ? rest.split(/\s+/) : [];
        const firstLooksLikeCode = tokens[0] && /^[A-Za-z0-9_-]{4,20}$/.test(tokens[0]);
        let code = '';
        let desc = '玩家分享的谷地工坊图纸';
        if (firstLooksLikeCode) {
            code = tokens[0];
            if (tokens.length > 1)
                desc = tokens.slice(1).join(' ').trim();
        }
        else if (bind.starCode) {
            code = bind.starCode;
            if (rest)
                desc = rest;
        }
        else {
            await this.reply('请提供 4~20 位星球编号（例：p星球 分享 76723 迷宫花园），或先使用「p绑定星空码 <码>」绑定后免输入分享。');
            return true;
        }
        const mod = moderateText(desc);
        if (!mod.allowed || mod.reviewRequired) {
            await this.reply(mod.reason || '说明包含敏感词，暂未上架');
            return true;
        }
        const share = {
            id: shortId('pl'),
            code,
            title: `谷地工坊-${code}`,
            description: desc,
            imageUrl: images[0],
            authorQq: String(this.e.user_id),
            authorName: this.e.sender?.card || this.e.sender?.nickname || bind.nickname || `UID:${bind.uid}`,
            verifiedWithWorkshop: false,
            workshopUrl: `https://petitmaker.com.cn/?id=${encodeURIComponent(code)}`,
            createdAt: new Date().toISOString(),
        };
        const res = await sourceManager.mutate('planetShare', (adapter, ctx) => adapter.createPlanetShare?.(share, ctx));
        if (!res.ok || !res.data) {
            await this.reply(`分享失败：${res.error || '请稍后重试'}`);
            return true;
        }
        await this.reply(`星球编号 ${res.data.code} 分享成功！（玩家自述，未核验，已附预览图）\n谷地工坊直达：${res.data.workshopUrl}`);
        return true;
    }
    async queryPlanet() {
        const raw = this.parseMsgPrefix();
        const q = raw.replace(/^星球\s*/, '').trim().toLowerCase();
        const res = await sourceManager.queryFirst('planetShare', (adapter, ctx) => adapter.getPlanetShares?.(ctx));
        const all = res.data || [];
        const list = q
            ? all.filter(p => p.code.toLowerCase().includes(q) ||
                p.title.toLowerCase().includes(q) ||
                p.description.toLowerCase().includes(q))
            : all;
        if (!list.length) {
            await this.reply(`未找到与「${q}」相关的星球记录。若为谷地工坊编号，可直接访问：https://petitmaker.com.cn/?id=${encodeURIComponent(q)}（玩家自述，未核验）`);
            return true;
        }
        const top = list.slice(0, 5);
        const fallback = [
            `【谷地工坊星球分享】（来源：${res.meta.sourceName}${res.meta.isMock ? ' · Mock' : ''}）`,
            ...top.map(p => `▸ ${p.title}（${p.verifiedWithWorkshop ? '已核验' : '玩家自述，未核验'}）\n  说明：${p.description || '无'}\n  分享人：${p.authorName} · ${formatShortTime(p.createdAt)}\n  工坊直达：${p.workshopUrl}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'PETIT MAKER',
            title: '谷地工坊星球分享列表',
            subtitle: '连接 petitmaker.com.cn 图纸编号与星光小站社区分享',
            sourceLabel: `${res.meta.sourceName}${res.meta.isMock ? '（Mock）' : ''}`,
            isMock: res.meta.isMock,
            sections: top.map(p => ({
                title: p.title,
                badge: p.verifiedWithWorkshop ? '已核验' : '玩家自述，未核验',
                badgeType: p.verifiedWithWorkshop ? 'mint' : 'warn',
                rows: [
                    { label: '工坊编号', value: p.code },
                    { label: '图纸说明', value: p.description || '无' },
                    ...(p.imageUrl ? [{ label: '预览图', value: '已附带' }] : []),
                    { label: '分享人', value: `${p.authorName} · ${formatShortTime(p.createdAt)}` },
                    { label: '谷地工坊', value: p.workshopUrl },
                ],
            })),
        }, fallback);
    }
}
//# sourceMappingURL=planet.js.map