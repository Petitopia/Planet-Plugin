import { rulePrefix } from '../lib/common.js';
import { PetitPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import _ from 'lodash';
export class Help extends PetitPlugin {
    constructor() {
        super({
            name: '[Petit-Plugin]Help',
            dsc: 'petit help',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'help', 70),
            rule: [
                {
                    reg: `${rulePrefix}(帮助|help)$`,
                    fnc: 'help',
                },
            ],
        });
    }
    async help() {
        const lines = [
            '【Petit-Plugin 星布谷地插件（测试版）】',
            '当前为基础架构初始化版本，具体模块功能待开发。',
            '',
            '可用测试指令：',
            '- p帮助 / phelp / #星布谷地help',
        ];
        await this.reply(lines.join('\n'));
        return true;
    }
}
//# sourceMappingURL=help.js.map