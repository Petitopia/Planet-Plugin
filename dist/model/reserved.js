import { sourceManager } from '../lib/sources/manager.js';
import { readJson, writeJson } from '../lib/storage.js';
export async function getReservedGachaSummary(uid) {
    return sourceManager.queryFirst('gacha', (adapter, ctx) => adapter.getGachaSummary?.(uid, ctx));
}
export async function getReservedAccountNote(uid) {
    return sourceManager.queryFirst('account', (adapter, ctx) => adapter.getAccountNote?.(uid, ctx));
}
export function recordSelfStamina(qq, stamina, maxStamina = 160) {
    const all = readJson('stamina.json', {});
    const safeVal = Math.max(0, Math.min(maxStamina, Math.round(stamina)));
    const record = {
        qq,
        stamina: safeVal,
        maxStamina,
        updatedAt: new Date().toISOString(),
    };
    all[qq] = record;
    writeJson('stamina.json', all);
    return record;
}
export function getSelfStamina(qq) {
    const all = readJson('stamina.json', {});
    return all[qq] || null;
}
//# sourceMappingURL=reserved.js.map