import _ from 'lodash';
import { formatTime, rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { loadStore, saveStore } from '../lib/accountStore.js';
registerHelpModule({
    id: 'account',
    title: '个人账号',
    icon: '🪪',
    priority: 10,
    items: [
        { title: '绑定游戏信息', desc: '绑定游戏名 + UID + 星空码；同一 QQ 可绑定多个账号', commands: ['绑定 <游戏名> <UID> <星空码>'] },
        { title: '更新游戏信息', desc: '更新指定 UID 的游戏名与星空码', commands: ['更新 <游戏名> <UID> <星空码>'] },
        { title: '切换当前账号', desc: '在已绑定的多个账号间切换当前使用的账号', commands: ['切换 <UID>'] },
        { title: '查看绑定信息', desc: '查看本人或 @他人 的绑定账号列表与当前账号', commands: ['我的', '绑定信息', '绑定信息 @某人'] },
        { title: '解除绑定', desc: '解除当前账号绑定；可用「解绑 <UID>」解除指定账号', commands: ['解绑', '解绑 <UID>'] },
    ],
});
export class Account extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Account',
            dsc: '星布谷地账号绑定（游戏名 / UID / 星空码）',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'bind', 70),
            rule: [
                { reg: `${rulePrefix}\\s*绑定\\s+(.+?)\\s+(\\d{6,12})\\s+([A-Za-z0-9]{4,16})$`, fnc: 'bindGame' },
                { reg: `${rulePrefix}\\s*更新\\s+(.+?)\\s+(\\d{6,12})\\s+([A-Za-z0-9]{4,16})$`, fnc: 'updateGame' },
                { reg: `${rulePrefix}\\s*切换\\s+(\\d{6,12})$`, fnc: 'switchAccount' },
                { reg: `${rulePrefix}\\s*解绑(?:\\s+(\\d{6,12}))?$`, fnc: 'unbind' },
                { reg: `${rulePrefix}\\s*(我的|绑定信息)$`, fnc: 'myInfo' },
            ],
        });
    }
    nickname() { return this.e?.sender?.card || this.e?.sender?.nickname || ''; }
    async bindGame() {
        const raw = this.parseMsgPrefix();
        const m = /^绑定\s+(.+?)\s+(\d{6,12})\s+([A-Za-z0-9]{4,16})$/.exec(raw);
        if (!m) {
            await this.reply('用法：p绑定 <游戏名> <UID> <星空码>\n例：p绑定 云果 100000001 XBGD1234');
            return true;
        }
        return this.upsert(m[1], m[2], m[3], '绑定');
    }
    async updateGame() {
        const raw = this.parseMsgPrefix();
        const m = /^更新\s+(.+?)\s+(\d{6,12})\s+([A-Za-z0-9]{4,16})$/.exec(raw);
        if (!m) {
            await this.reply('用法：p更新 <游戏名> <UID> <星空码>');
            return true;
        }
        const store = loadStore();
        const qq = String(this.e.user_id);
        const existed = store[qq]?.bindings?.[m[2]];
        return this.upsert(m[1], m[2], m[3], existed ? '更新' : '绑定');
    }
    async upsert(gameName, uid, starCode, actionLabel) {
        const qq = String(this.e.user_id);
        const store = loadStore();
        const now = new Date().toISOString();
        const entry = store[qq] || { active: uid, bindings: {} };
        const prev = entry.bindings[uid];
        entry.bindings[uid] = {
            gameName: String(gameName), uid: String(uid), starCode: String(starCode).toUpperCase(),
            nickname: this.nickname() || prev?.nickname || '', boundAt: prev?.boundAt || now, updatedAt: now,
        };
        entry.active = uid;
        store[qq] = entry;
        saveStore(store);
        const total = Object.keys(entry.bindings).length;
        const fallback = [
            `【${actionLabel}成功】`, `游戏名：${entry.bindings[uid].gameName}`, `UID：${uid}`,
            `星空码：${entry.bindings[uid].starCode}`, `当前账号：${uid}（共 ${total} 个绑定）`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'PLANET ACCOUNT', title: `账号${actionLabel}成功`,
            subtitle: `${entry.bindings[uid].gameName} · UID ${uid}`, sourceLabel: '本地数据存储',
            sections: [{ title: '绑定详情', badge: '已绑定', badgeType: 'mint', rows: [
                        { label: '游戏名', value: entry.bindings[uid].gameName }, { label: '游戏 UID', value: uid },
                        { label: '星空码', value: entry.bindings[uid].starCode }, { label: '当前账号', value: `${uid}（共 ${total} 个）` },
                        { label: '更新时间', value: formatTime(now) },
                    ] }],
            notice: '绑定后即可使用 p商店 发布 / p寄售 发布 / p求购 发布 / p菜价 发布 等功能。',
        }, fallback);
    }
    async switchAccount() {
        const raw = this.parseMsgPrefix();
        const m = /^切换\s+(\d{6,12})$/.exec(raw);
        if (!m)
            return true;
        const uid = m[1];
        const qq = String(this.e.user_id);
        const store = loadStore();
        const entry = store[qq];
        if (!entry?.bindings?.[uid]) {
            const list = entry ? Object.keys(entry.bindings) : [];
            await this.reply(list.length ? `你未绑定 UID ${uid}。已绑定：${list.join('、')}` : '你还没有绑定任何账号，请先 p绑定 <游戏名> <UID> <星空码>');
            return true;
        }
        entry.active = uid;
        saveStore(store);
        const b = entry.bindings[uid];
        await this.reply(`已切换到「${b.gameName}」(UID ${uid})，星空码 ${b.starCode || '未填'}。`);
        return true;
    }
    async unbind() {
        const raw = this.parseMsgPrefix();
        const m = /^解绑(?:\s+(\d{6,12}))?$/.exec(raw);
        const qq = String(this.e.user_id);
        const store = loadStore();
        const entry = store[qq];
        if (!entry || !Object.keys(entry.bindings || {}).length) {
            await this.reply('你当前没有绑定任何账号，无需解绑。');
            return true;
        }
        const target = m?.[1] || entry.active;
        if (!entry.bindings[target]) {
            await this.reply(`未找到 UID ${target} 的绑定，已绑定：${Object.keys(entry.bindings).join('、')}`);
            return true;
        }
        const removed = entry.bindings[target];
        delete entry.bindings[target];
        const remain = Object.keys(entry.bindings);
        if (remain.length) {
            if (entry.active === target)
                entry.active = remain[0];
            store[qq] = entry;
        }
        else
            delete store[qq];
        saveStore(store);
        await this.reply(`已解绑「${removed.gameName}」(UID ${target})。${remain.length ? `当前账号：${remain[0]}` : '已无绑定账号。'}`);
        return true;
    }
    async myInfo() {
        const target = await this.resolveTargetQq();
        if (!target.ok)
            return true;
        const store = loadStore();
        const entry = store[target.qq];
        if (!entry || !Object.keys(entry.bindings || {}).length) {
            await this.reply(target.isOther ? `对方（${target.qq}）尚未绑定星布谷地账号。` : '你尚未绑定账号。发送「p绑定 <游戏名> <UID> <星空码>」即可绑定。');
            return true;
        }
        const active = entry.bindings[entry.active];
        const rows = Object.values(entry.bindings).map((b) => ({
            label: `${b.uid === entry.active ? '★ ' : ''}${b.gameName}`, value: `UID ${b.uid} · 星空码 ${b.starCode || '未填'}`,
        }));
        const fallback = [
            `【${target.isOther ? '他人' : '我的'}绑定信息】`, `QQ：${target.qq}`,
            `当前账号：${active ? `${active.gameName} (${active.uid})` : '无'}`, `星空码：${active?.starCode || '未绑定'}`,
            `共 ${rows.length} 个绑定：`,
            ...Object.values(entry.bindings).map((b) => `  ${b.uid === entry.active ? '★' : '·'} ${b.gameName} / ${b.uid} / ${b.starCode || '-'}`),
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'PROFILE', title: target.isOther ? '星友账号信息' : '我的账号信息',
            subtitle: active ? `${active.gameName} · UID ${active.uid}` : '未绑定', sourceLabel: '本地数据存储',
            sections: [{ title: `已绑定账号（${rows.length}）`, badge: '★ 当前', badgeType: 'mint', rows }],
            notice: rows.length > 1 ? '可用 p切换 <UID> 切换当前账号' : undefined,
        }, fallback);
    }
}
//# sourceMappingURL=account.js.map