import { configPath, dataPath, defPath, pluginName } from './path.js';
import chokidar from 'chokidar';
import YAML from 'yaml';
import path from 'path';
import fs from 'fs';
class Setting {
    defPath;
    configPath;
    defSet;
    config;
    dataPath;
    data;
    watcher;
    constructor() {
        this.defPath = defPath;
        this.defSet = {};
        this.configPath = configPath;
        this.config = {};
        this.dataPath = dataPath;
        this.data = {};
        this.watcher = { config: {}, defSet: {} };
        this.initCfg();
    }
    initCfg() {
        if (!fs.existsSync(this.defPath))
            return;
        const files = fs
            .readdirSync(this.defPath)
            .filter(file => file.endsWith('.yaml'));
        if (!fs.existsSync(this.configPath)) {
            fs.mkdirSync(this.configPath, { recursive: true });
        }
        for (const file of files) {
            if (!fs.existsSync(path.join(this.configPath, file))) {
                fs.copyFileSync(path.join(this.defPath, file), path.join(this.configPath, file));
            }
            this.watch(path.join(this.configPath, file), file.replace('.yaml', ''), 'config');
        }
    }
    getDefSet(app) {
        return this.getYaml(app, 'defSet');
    }
    getConfig(app) {
        return {
            ...this.getDefSet(app),
            ...this.getYaml(app, 'config'),
        };
    }
    getYaml(app, type) {
        const file = this.getFilePath(app, type);
        if (this[type][app])
            return this[type][app];
        try {
            this[type][app] = YAML.parse(fs.readFileSync(file, 'utf8')) || {};
        }
        catch (error) {
            logger.error(`[${pluginName}] 读取配置 [${app}] 失败`, error);
            return {};
        }
        this.watch(file, app, type);
        return this[type][app];
    }
    getFilePath(app, type) {
        return type === 'defSet'
            ? path.join(this.defPath, `${app}.yaml`)
            : path.join(this.configPath, `${app}.yaml`);
    }
    watch(file, app, type) {
        if (this.watcher[type][app])
            return;
        const watcher = chokidar.watch(file);
        watcher.on('change', () => {
            delete this[type][app];
            logger.mark(`[${pluginName}][修改配置文件][${type}][${app}]`);
        });
        this.watcher[type][app] = watcher;
    }
}
export default new Setting();
//# sourceMappingURL=settings.js.map