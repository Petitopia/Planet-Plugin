import { rulePrefix } from './common.js';
export class PetitPlugin extends plugin {
    parseMsgPrefix() {
        return this.e.msg?.replace(new RegExp(rulePrefix), '').trim();
    }
}
//# sourceMappingURL=plugin.js.map