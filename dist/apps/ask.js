import _ from 'lodash';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { answerQuestion } from '../model/qa.js';
registerHelpModule({
    id: 'community',
    title: '星谷社区',
    icon: '🌌',
    priority: 40,
    items: [
        {
            title: '知识问答助手',
            desc: '优先命中本地结构化知识库并附来源；知识库外默认拒答防幻觉',
            commands: ['#星布谷地问 <问题>'],
        },
    ],
});
export class Ask extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]Ask',
            dsc: '星布谷地知识库问答',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'ask', 75),
            rule: [
                {
                    reg: '^#?星布谷地问\\s*(.*)$',
                    fnc: 'ask',
                },
            ],
        });
    }
    async ask() {
        const raw = (this.e?.msg || '').replace(/^#?星布谷地问\s*/, '').trim();
        const res = await answerQuestion(raw);
        if (!res.answered) {
            await this.reply(res.answer);
            return true;
        }
        return this.replyRender('card/index.html', {
            enTitle: 'KNOWLEDGE QA',
            title: `问答：${raw}`,
            subtitle: res.usedLlm ? '外部 LLM 辅助回答（仅供参考）' : '本地知识库检索直出（零幻觉）',
            sourceLabel: res.usedLlm ? 'LLM 兜底' : '本地结构化知识库',
            sections: res.facts.length
                ? res.facts.map(f => ({
                    title: f.title,
                    badge: f.category,
                    badgeType: 'mint',
                    rows: [
                        { label: '解答', value: f.content },
                        { label: '来源', value: f.source },
                    ],
                }))
                : [
                    {
                        title: '回答结果',
                        badge: 'AI 辅助',
                        badgeType: 'gold',
                        rows: [{ label: '正文', value: res.answer }],
                    },
                ],
        }, res.answer);
    }
}
//# sourceMappingURL=ask.js.map