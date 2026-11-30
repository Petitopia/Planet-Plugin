import _ from 'lodash';
import { formatTime, rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { readJson, writeJson } from '../lib/storage.js';
import { getSelfStamina, recordSelfStamina } from '../model/reserved.js';
registerHelpModule({
    id: 'bind',
    title: '账号绑定',
    icon: '🪪',
    priority: 2,
    items: [
        {
            title: '绑定游戏 UID',
            desc: '绑定 7 位游戏 UID，用于发布组队/寄售/求购/排行与打卡归属校验',
            commands: ['绑定 <7位UID>'],
        },
        {
            title: '查看绑定信息',
            desc: '查看本人（或 @他人，受 query.others 控制）的 UID 绑定卡片',
            commands: ['我的', '绑定信息'],
        },
        {
            title: '解除绑定',
            desc: '清除当前 QQ 的游戏 UID 绑定映射',
            commands: ['解绑'],
        },
        {
            title: '自报体力记录',
            desc: '官方便签接口未开放前的免费替代方案：手动记录与估算当前体力',
            commands: ['自报体力 <当前体力>'],
        },
    ],
});
export class Bind extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Bind',
            dsc: '星布谷地 UID 绑定',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'bind', 70),
            rule: [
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
                {
                    reg: `${rulePrefix}\\s*自报体力(?:\\s+(\\d+))?$`,
                    fnc: 'selfStamina',
                },
            ],
        });
    }
    async bindUid() {
        const raw = this.parseMsgPrefix();
        const match = /^绑定\s*([A-Za-z0-9_-]+)$/.exec(raw);
        const uid = (match?.[1] || '').trim();
        if (!/^\d{7}$/.test(uid)) {
            await this.reply('UID 格式错误：请输入 7 位数字游戏 UID（例：p绑定 1000001）');
            return true;
        }
        const qq = String(this.e.user_id);
        const map = readJson('bind.json', {});
        const now = new Date().toISOString();
        const nickname = this.e.sender?.card || this.e.sender?.nickname || `旅人${qq.slice(-4)}`;
        const info = {
            qq,
            uid,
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
                        { label: '更新时间', value: formatTime(info.updatedAt) },
                    ],
                },
            ],
            notice: '未绑定状态仍可正常使用所有查询类指令（匿名模式）。',
        }, fallback);
    }
    async myInfo() {
        const target = await this.resolveTargetQq();
        if (!target.ok)
            return true;
        const info = this.getBindInfo(target.qq);
        if (!info) {
            await this.reply(target.isOther
                ? `对方（${target.qq}）尚未绑定星布谷地 UID。`
                : '你尚未绑定游戏 UID（所有查询功能仍可匿名使用）。发送「p绑定 <7位UID>」即可绑定。');
            return true;
        }
        const fallback = [
            `【${target.isOther ? '他人' : '我的'}绑定信息】`,
            `昵称：${info.nickname || '未记录'}`,
            `QQ：${info.qq}`,
            `游戏 UID：${info.uid}`,
            `绑定时间：${formatTime(info.boundAt)}`,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'PROFILE',
            title: target.isOther ? '星友绑定卡片' : '我的星谷名片',
            subtitle: `UID ${info.uid}`,
            sourceLabel: '本地数据存储',
            sections: [
                {
                    title: '基础档案',
                    badge: '已绑定',
                    badgeType: 'mint',
                    rows: [
                        { label: '昵称', value: info.nickname || '星谷旅人' },
                        { label: 'QQ 号', value: info.qq },
                        { label: '游戏 UID', value: info.uid },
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
            await this.reply('当前未绑定任何游戏 UID，无需解绑。');
            return true;
        }
        const oldUid = map[qq].uid;
        delete map[qq];
        writeJson('bind.json', map);
        await this.reply(`已解除 QQ ${qq} 与 UID ${oldUid} 的绑定。`);
        return true;
    }
    async selfStamina() {
        const raw = this.parseMsgPrefix();
        const match = /^自报体力(?:\s+(\d+))?$/.exec(raw);
        const qq = String(this.e.user_id);
        if (match?.[1] !== undefined) {
            const rec = recordSelfStamina(qq, Number(match[1]));
            const lack = Math.max(0, rec.maxStamina - rec.stamina);
            await this.reply(`已记录自报体力：${rec.stamina}/${rec.maxStamina}（还差 ${lack} 点回满）。\n注：待官方开放账号 API 后将自动切换真实便签查询。`);
            return true;
        }
        const existing = getSelfStamina(qq);
        if (!existing) {
            await this.reply('暂未记录自报体力。发送「p自报体力 120」即可手动登记当前体力。');
            return true;
        }
        await this.reply(`最近记录体力：${existing.stamina}/${existing.maxStamina}（记录于 ${formatTime(existing.updatedAt)}）`);
        return true;
    }
}
//# sourceMappingURL=bind.js.map