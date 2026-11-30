import _ from 'lodash';
import { rulePrefix } from '../lib/common.js';
import { getHelpModuleByName, getHelpModules, registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import version from '../lib/version.js';
registerHelpModule({
    id: 'help',
    title: '帮助与基础',
    icon: '🌟',
    priority: 1,
    items: [
        {
            title: '插件帮助',
            desc: '查看全部指令总览，或加模块名查看分组详情（例：p帮助 菜谱）',
            commands: ['帮助', 'help', '帮助 <模块名>'],
        },
    ],
});
export class Help extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Help',
            dsc: '星布谷地帮助',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'help', 70),
            rule: [
                {
                    reg: `${rulePrefix}\\s*(帮助|help)(?:\\s+(.+))?$`,
                    fnc: 'help',
                },
            ],
        });
    }
    async help() {
        const raw = this.parseMsgPrefix();
        const match = /^(?:帮助|help)(?:\s+(.+))?$/i.exec(raw);
        const moduleQuery = match?.[1]?.trim();
        const isAdmin = this.isGroupAdminOrMaster();
        let helpData = getHelpModules(isAdmin);
        let focusTitle = '星布谷地指令帮助';
        if (moduleQuery) {
            const target = getHelpModuleByName(moduleQuery, isAdmin);
            if (!target) {
                const names = helpData.map(m => m.title).join('、');
                await this.reply(`未找到模块「${moduleQuery}」。可用模块：${names}`);
                return true;
            }
            helpData = [target];
            focusTitle = `${target.title} · 模块帮助`;
        }
        const fallbackLines = [
            `【${focusTitle} v${version.version}】`,
            '前缀支持：p / pp / planet / #星布谷地 / #杏鲍菇',
            '',
            ...helpData.map(m => `▸ ${m.title}\n` +
                m.items.map(it => `  - ${it.title}：${it.commands.map(c => `p${c}`).join(' / ')}`).join('\n')),
            '',
            '注：非官方玩家自制插件，仅供学习使用，数据以游戏内实际为准。',
        ];
        return this.replyRender('help/index.html', {
            helpData,
            focusTitle,
            version: version.version,
            dataUpdatedAt: '2026-11-29',
        }, fallbackLines.join('\n'));
    }
}
//# sourceMappingURL=help.js.map