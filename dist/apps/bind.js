import _ from 'lodash';
import { formatTime, rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import { validateStarCode } from '../lib/safety.js';
import settings from '../lib/settings.js';
import { readJson, writeJson } from '../lib/storage.js';
registerHelpModule({
    id: 'account',
    title: '个人账号',
    icon: '🪪',
    priority: 10,
    items: [
        {
            title: '绑定游戏 UID',
            desc: '绑定游戏 UID，用于发布组队/寄售/求购/排行与打卡归属校验',
            commands: ['绑定 <UID>'],
        },
        {
            title: '绑定/更新/解绑星空码',
            desc: '绑定用于直接拜访星球的星空码（仅大写字母和数字）',
            commands: ['绑定星空码 <星空码>', '更新星空码 <星空码>', '解绑星空码'],
        },
        {
            title: '查看绑定信息',
            desc: '查看本人（或 @他人，受 query.others 控制）的 UID 与星空码绑定卡片',
            commands: ['我的', '绑定信息'],
        },
        {
            title: '解除绑定',
            desc: '清除当前 QQ 的游戏 UID 与星空码绑定映射',
            commands: ['解绑'],
        },
    ],
});
export class Bind extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Bind',
            dsc: '星布谷地 UID 与星空码绑定',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'bind', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(?:绑定|更新)星空码\\s+([A-Za-z0-9_-]+)$`,
                    fnc: 'bindStarCode',
                },
                {
                    reg: `${rulePrefix}\\s*解绑星空码$`,
                    fnc: 'unbindStarCode',
                },
                {
                    reg: `${rulePrefix}\\s*绑定\\s*([A-Za-z0-9_-]+)$`,
                    fnc: 'bindUid',
                },
                {
                    reg: `${rulePrefix}\\s*(我的|绑定信息)$`,
                    fnc: 'myInfo',
                },
                {
                    reg: `${rulePrefix}\\s*解绑$`,
                    fnc: 'unbindUid',
                },
            ],
        });
    }
    async bindUid() {
        const raw = this.parseMsgPrefix();
        const match = /^绑定\s*([A-Za-z0-9_-]+)$/.exec(raw);
        const uid = (match?.[1] || '').trim();
        if (!/^\d{7,12}$/.test(uid)) {
            await this.reply('UID 格式错误：请输入 7~12 位数字游戏 UID（例：p绑定 1000001）');
            return true;
        }
        const qq = String(this.e.user_id);
        const map = readJson('bind.json', {});
        const now = new Date().toISOString();
        const nickname = this.e.sender?.card || this.e.sender?.nickname || `旅人${qq.slice(-4)}`;
        const info = {
            qq,
            uid,
            starCode: map[qq]?.starCode,
            nickname,
            boundAt: map[qq]?.boundAt || now,
            updatedAt: now,
        };
        map[qq] = info;
        writeJson('bind.json', map);
        const fallback = [
            '【绑定成功】',
            `昵称：${nickname}`,
            `游戏 UID：${uid}`,
            ...(info.starCode ? [`星空码：${info.starCode}`] : []),
            `绑定时间：${formatTime(info.updatedAt)}`,
            '提示：现在可使用 p组队 发布 / p邀请码 发布 / p排行 提交 等互助功能。',
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'PLANET ID BIND',
            title: '游戏 UID 绑定成功',
            subtitle: `QQ ${qq} 已关联星布谷地身份`,
            sourceLabel: '本地数据存储',
            sections: [
                {
                    title: '绑定详情',
                    badge: '已绑定',
                    badgeType: 'mint',
                    rows: [
                        { label: '群昵称', value: nickname },
                        { label: 'QQ 号', value: qq },
                        { label: '游戏 UID', value: uid },
                        { label: '星空码', value: info.starCode || '未绑定（可用 p绑定星空码 绑定）' },
                        { label: '更新时间', value: formatTime(info.updatedAt) },
                    ],
                },
            ],
            notice: '未绑定状态仍可正常使用所有查询类指令（匿名模式）。',
        }, fallback);
    }
    async bindStarCode() {
        const raw = this.parseMsgPrefix();
        const match = /^(绑定|更新)星空码\s+([A-Za-z0-9_-]+)$/.exec(raw);
        const actionLabel = match?.[1] || '绑定';
        const rawCode = (match?.[2] || '').trim();
        const check = validateStarCode(rawCode);
        if (!check.ok) {
            await this.reply(check.reason || '星空码格式无效：仅支持大写字母和数字');
            return true;
        }
        const qq = String(this.e.user_id);
        const map = readJson('bind.json', {});
        const now = new Date().toISOString();
        const nickname = this.e.sender?.card || this.e.sender?.nickname || map[qq]?.nickname || `旅人${qq.slice(-4)}`;
        const info = {
            qq,
            uid: map[qq]?.uid || '',
            starCode: check.normalized,
            nickname,
            boundAt: map[qq]?.boundAt || now,
            updatedAt: now,
        };
        map[qq] = info;
        writeJson('bind.json', map);
        const fallback = [
            `【星空码${actionLabel}成功】`,
            `昵称：${nickname}`,
            `星空码：${info.starCode}（可用于直接拜访星球）`,
            ...(info.uid ? [`游戏 UID：${info.uid}`] : []),
            `更新时间：${formatTime(info.updatedAt)}`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'STAR CODE BIND',
            title: `星空码${actionLabel}成功`,
            subtitle: `星空码 ${info.starCode} · 用于直接拜访星球`,
            sourceLabel: '本地数据存储',
            sections: [
                {
                    title: '绑定详情',
                    badge: '已绑定',
                    badgeType: 'mint',
                    rows: [
                        { label: '群昵称', value: nickname },
                        { label: 'QQ 号', value: qq },
                        { label: '星空码', value: info.starCode || '' },
                        { label: '游戏 UID', value: info.uid || '未绑定' },
                        { label: '更新时间', value: formatTime(info.updatedAt) },
                    ],
                },
            ],
        }, fallback);
    }
    async unbindStarCode() {
        const qq = String(this.e.user_id);
        const map = readJson('bind.json', {});
        const existing = map[qq];
        if (!existing || !existing.starCode) {
            await this.reply('当前未绑定星空码，无需解绑。');
            return true;
        }
        const oldCode = existing.starCode;
        if (existing.uid) {
            delete existing.starCode;
            existing.updatedAt = new Date().toISOString();
            map[qq] = existing;
        }
        else {
            delete map[qq];
        }
        writeJson('bind.json', map);
        await this.reply(`已解除 QQ ${qq} 的星空码（${oldCode}）绑定。`);
        return true;
    }
    async myInfo() {
        const target = await this.resolveTargetQq();
        if (!target.ok)
            return true;
        const info = this.getBindInfo(target.qq);
        if (!info || (!info.uid && !info.starCode)) {
            await this.reply(target.isOther
                ? `对方（${target.qq}）尚未绑定星布谷地 UID 或星空码。`
                : '你尚未绑定游戏 UID（所有查询功能仍可匿名使用）。发送「p绑定 <UID>」或「p绑定星空码 <星空码>」即可绑定。');
            return true;
        }
        const fallback = [
            `【${target.isOther ? '他人' : '我的'}绑定信息】`,
            `昵称：${info.nickname || '未记录'}`,
            `QQ：${info.qq}`,
            `游戏 UID：${info.uid || '未绑定'}`,
            `星空码：${info.starCode || '未绑定'}`,
            `绑定时间：${formatTime(info.boundAt)}`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'PROFILE',
            title: target.isOther ? '星友绑定卡片' : '我的星谷名片',
            subtitle: info.uid ? `UID ${info.uid}` : `星空码 ${info.starCode}`,
            sourceLabel: '本地数据存储',
            sections: [
                {
                    title: '基础档案',
                    badge: '已绑定',
                    badgeType: 'mint',
                    rows: [
                        { label: '昵称', value: info.nickname || '星谷旅人' },
                        { label: 'QQ 号', value: info.qq },
                        { label: '游戏 UID', value: info.uid || '未绑定' },
                        { label: '星空码', value: info.starCode || '未绑定' },
                        { label: '首次绑定', value: formatTime(info.boundAt) },
                    ],
                },
            ],
        }, fallback);
    }
    async unbindUid() {
        const qq = String(this.e.user_id);
        const map = readJson('bind.json', {});
        if (!map[qq]) {
            await this.reply('当前未绑定任何游戏 UID 或星空码，无需解绑。');
            return true;
        }
        const oldUid = map[qq].uid;
        const oldStar = map[qq].starCode;
        delete map[qq];
        writeJson('bind.json', map);
        const parts = [oldUid ? `UID ${oldUid}` : '', oldStar ? `星空码 ${oldStar}` : ''].filter(Boolean).join(' 及 ');
        await this.reply(`已解除 QQ ${qq} 与 ${parts || '账号'} 的绑定。`);
        return true;
    }
}
//# sourceMappingURL=bind.js.map