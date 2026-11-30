import _ from 'lodash';
import { clearAssetCache, getAssetCacheStats } from '../lib/assets.js';
import { rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { sourceManager } from '../lib/sources/manager.js';
import version from '../lib/version.js';
registerHelpModule({
    id: 'manage',
    title: '管理与数据源',
    icon: '⚙️',
    priority: 100,
    adminOnly: true,
    items: [
        {
            title: '多数据源优先级管理',
            desc: '查看数据源列表、设置优先级 (0-100) 或启用/禁用指定源',
            commands: ['数据源', '设置源优先级 <id> <0-100>', '启用数据源 <id>', '禁用数据源 <id>'],
            adminOnly: true,
        },
        {
            title: '别名与缓存管理',
            desc: '管理物品/友邻别名映射、设置渲染精度、清理资源下载缓存与查看版本',
            commands: ['添加 <规范名> 别名 <别名>', '删除别名 <别名>', '删除资源缓存', '设置渲染精度 <50-200>', '版本'],
            adminOnly: true,
        },
    ],
});
export class Manage extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Manage',
            dsc: '星布谷地插件与多数据源管理',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'manage', 65),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(数据源|源列表|数据源状态)$`,
                    fnc: 'listSources',
                },
                {
                    reg: `${rulePrefix}\\s*设置源优先级\\s+(\\S+)\\s+(-?\\d+)$`,
                    fnc: 'setSourcePriority',
                },
                {
                    reg: `${rulePrefix}\\s*(启用|禁用)数据源\\s+(\\S+)$`,
                    fnc: 'toggleSource',
                },
                {
                    reg: `${rulePrefix}\\s*添加\\s+(\\S+)\\s+别名\\s+(\\S+)$`,
                    fnc: 'addAlias',
                },
                {
                    reg: `${rulePrefix}\\s*删除别名\\s+(\\S+)$`,
                    fnc: 'deleteAlias',
                },
                {
                    reg: `${rulePrefix}\\s*设置渲染精度\\s+(\\d+)$`,
                    fnc: 'setRenderScale',
                },
                {
                    reg: `${rulePrefix}\\s*删除(全部|所有)?资源(缓存)?$`,
                    fnc: 'clearCache',
                },
                {
                    reg: `${rulePrefix}\\s*(插件)?版本$`,
                    fnc: 'showVersion',
                },
            ],
        });
    }
    async listSources() {
        const sources = sourceManager.listSources();
        const fallback = [
            '【多数据源优先级配置（0-100，数值越大越优先）】',
            ...sources.map(s => `▸ ${s.id} | ${s.name} | 优先级: ${s.priority} | ${s.enabled ? '已启用' : '已禁用'}${s.reserved ? ' [预留]' : ''}${s.isMock ? ' [Mock]' : ''}\n  覆盖领域：${s.domains.join(', ')}`),
            '\n调整指令：p设置源优先级 <id> <0-100> ｜ p启用数据源 <id> / p禁用数据源 <id>',
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'DATA SOURCES',
            title: '多数据源优先级调度表',
            subtitle: '按 0-100 优先级降序尝试，异常时自动降级到缓存与兜底源',
            sourceLabel: 'config/sources.yaml',
            sections: sources.map(s => ({
                title: `${s.name}（${s.id}）`,
                badge: `优先级 ${s.priority} · ${s.enabled ? '启用' : '禁用'}`,
                badgeType: !s.enabled ? 'warn' : s.isMock ? 'gold' : 'mint',
                rows: [
                    { label: '覆盖领域', value: s.domains.join('、') },
                    ...(s.baseUrl ? [{ label: '接口地址', value: s.baseUrl }] : []),
                    { label: '说明', value: s.description || '无' },
                ],
            })),
        }, fallback);
    }
    async setSourcePriority() {
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅管理员或 Bot 主人可调整数据源优先级。');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^设置源优先级\s+(\S+)\s+(-?\d+)$/.exec(raw);
        const id = match?.[1] || '';
        const priority = Number(match?.[2] ?? 50);
        const res = sourceManager.setSourcePriority(id, priority);
        await this.reply(res.message);
        return true;
    }
    async toggleSource() {
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅管理员或 Bot 主人可启用/禁用数据源。');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^(启用|禁用)数据源\s+(\S+)$/.exec(raw);
        const enable = match?.[1] === '启用';
        const id = match?.[2] || '';
        const res = sourceManager.setSourceEnabled(id, enable);
        await this.reply(res.message);
        return true;
    }
    async addAlias() {
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅管理员或 Bot 主人可修改别名表。');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^添加\s+(\S+)\s+别名\s+(\S+)$/.exec(raw);
        const canonical = match?.[1] || '';
        const alias = match?.[2] || '';
        settings.addArrayleConfig('alias', canonical, alias);
        await this.reply(`已添加别名映射：「${alias}」→「${canonical}」`);
        return true;
    }
    async deleteAlias() {
        if (!this.isGroupAdminOrMaster()) {
            await this.reply('权限不足：仅管理员或 Bot 主人可删除别名。');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^删除别名\s+(\S+)$/.exec(raw);
        const target = match?.[1] || '';
        const all = settings.getConfig('alias') || {};
        let removed = false;
        for (const key of Object.keys(all)) {
            if (Array.isArray(all[key]) && all[key].includes(target)) {
                settings.removeArrayleConfig('alias', key, target);
                removed = true;
            }
        }
        await this.reply(removed ? `已删除别名「${target}」。` : `未在别名表中找到「${target}」。`);
        return true;
    }
    async setRenderScale() {
        if (!this.e.isMaster) {
            await this.reply('仅 Bot 主人可设置渲染精度。');
            return true;
        }
        const raw = this.parseMsgPrefix();
        const match = /^设置渲染精度\s+(\d+)$/.exec(raw);
        const val = Math.max(50, Math.min(200, Number(match?.[1] || 100)));
        settings.setSingleConfig('config', 'render', { scale: val });
        await this.reply(`已将渲染精度设置为 ${val}（范围 50~200）。`);
        return true;
    }
    async clearCache() {
        if (!this.e.isMaster) {
            await this.reply('仅 Bot 主人可清理资源缓存。');
            return true;
        }
        const stats = getAssetCacheStats();
        const res = clearAssetCache();
        await this.reply(`已清理下载缓存资源：共删除 ${res.deletedFiles} 个文件（原占用 ${Math.round(stats.bytes / 1024)} KB）。`);
        return true;
    }
    async showVersion() {
        const latest = version.changelogs[0];
        const lines = [
            `【Planet-Plugin v${version.version}】`,
            `运行环境：${version.name} ${version.yunzai}`,
            ...(latest
                ? [`最近更新 (${latest.version})：`, ...latest.logs.map(l => `- ${l.title.replace(/<[^>]+>/g, '')}`)]
                : ['暂无更新日志']),
        ];
        await this.reply(lines.join('\n'));
        return true;
    }
}
//# sourceMappingURL=manage.js.map