import path from 'path';
import _ from 'lodash';
import { DISCLAIMER_TEXT, rulePrefix } from './common.js';
import { pluginName, resourcesPath } from './path.js';
import settings from './settings.js';
import version from './version.js';
import { readJson } from './storage.js';
import { appendButtons } from './buttons.js';
export class PlanetPlugin extends plugin {
    parseMsgPrefix() {
        return (this.e?.msg || '').replace(new RegExp(rulePrefix), '').trim();
    }
    getBindInfo(qq) {
        const targetQq = String(qq || this.e?.user_id || '');
        if (!targetQq)
            return null;
        const map = readJson('bind.json', {});
        return map[targetQq] || null;
    }
    async resolveTargetQq() {
        const selfQq = String(this.e?.user_id || '');
        const atQq = this.e?.at ? String(this.e.at) : '';
        if (!atQq || atQq === selfQq) {
            return { ok: true, qq: selfQq, isOther: false };
        }
        const allowOthers = _.get(settings.getConfig('config'), 'query.others', true);
        if (!allowOthers && !this.e?.isMaster) {
            await this.reply('当前配置已关闭查询他人信息，仅支持查询自己的数据。');
            return { ok: false, qq: atQq, isOther: true };
        }
        return { ok: true, qq: atQq, isOther: true };
    }
    async requireBind() {
        const bind = this.getBindInfo();
        if (!bind || !bind.uid) {
            await this.reply('发布/提交类功能需先绑定游戏 UID，请发送：p绑定 <UID>（例：p绑定 1000001）');
            return null;
        }
        return bind;
    }
    extractImages() {
        const urls = [];
        if (Array.isArray(this.e?.img)) {
            for (const item of this.e.img) {
                if (typeof item === 'string' && item.trim()) {
                    urls.push(item.trim());
                }
            }
        }
        if (Array.isArray(this.e?.message)) {
            for (const seg of this.e.message) {
                if (seg && typeof seg === 'object' && seg.type === 'image') {
                    const val = seg.url || seg.file;
                    if (typeof val === 'string' && val.trim() && !urls.includes(val.trim())) {
                        urls.push(val.trim());
                    }
                }
            }
        }
        return urls;
    }
    isGroupAdminOrMaster() {
        if (this.e?.isMaster)
            return true;
        if (!this.e?.isGroup)
            return false;
        const role = this.e?.sender?.role;
        if (role === 'owner' || role === 'admin')
            return true;
        if (typeof this.e?.member?.is_admin === 'boolean' && this.e.member.is_admin)
            return true;
        if (typeof this.e?.member?.is_owner === 'boolean' && this.e.member.is_owner)
            return true;
        return false;
    }
    getRecallSeconds() {
        const val = Number(_.get(settings.getConfig('config'), 'recallMsg', 0));
        return Number.isFinite(val) && val > 0 ? Math.min(120, val) : 0;
    }
    async render(renderPath, renderData = {}, cfg = {}) {
        const e = this.e || cfg?.e;
        if (!e?.runtime?.render) {
            return null;
        }
        const renderCfg = _.get(settings.getConfig('config'), 'render', { scale: 100 });
        const scaleCfg = _.get(renderCfg, 'scale', 100);
        const scaleCfgValue = Math.min(2, Math.max(0.5, scaleCfg / 100)) * 2;
        const scale = (cfg?.scale || 1) * scaleCfgValue;
        const pct = `style='transform:scale(${scale})'`;
        const layoutPathFull = path.join(resourcesPath, 'common/layout/');
        return e.runtime.render(pluginName, renderPath, renderData, {
            ...cfg,
            beforeRender({ data }) {
                const resPath = data.pluResPath || `${resourcesPath}/`;
                const layoutPath = `${resPath}common/layout/`;
                const idx = renderPath.lastIndexOf('/');
                const renderPathDir = idx >= 0 ? renderPath.substring(0, idx + 1) : '';
                const renderPathFull = `${resPath}${renderPathDir}`;
                return {
                    player: e?.playerCard,
                    ...data,
                    _res_path: resPath,
                    _layout_path: layoutPath,
                    defaultLayout: path.join(layoutPathFull, 'index.html'),
                    sys: {
                        scale: pct,
                        resourcesPath: resPath,
                        currentPath: renderPathFull,
                        header: path.join(layoutPathFull, 'header.html'),
                        disclaimer: DISCLAIMER_TEXT,
                        copyright: `Created By ${version.name} ${version.yunzai} & ${pluginName} v${version.version}`,
                        createdby: `Created By <span class="highlight">${pluginName}</span> <span class="ver">v${version.version}</span> & <span class="highlight">Petitopia</span>`,
                    },
                    quality: cfg.quality || 90,
                };
            },
        });
    }
    async replyRender(renderPath, renderData, fallbackText, buttons) {
        try {
            const img = await this.render(renderPath, renderData, { retType: 'base64' });
            if (img) {
                await this.reply(appendButtons(img, buttons));
                return true;
            }
        }
        catch (err) {
            if (typeof logger !== 'undefined') {
                logger.warn(`[${pluginName}] 渲染 ${renderPath} 失败，回退文本输出`, err);
            }
        }
        await this.reply(appendButtons(fallbackText, buttons));
        return true;
    }
}
//# sourceMappingURL=plugin.js.map