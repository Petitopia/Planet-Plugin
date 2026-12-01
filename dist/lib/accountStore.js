import { readJson, writeJson } from './storage.js';
const STORE = 'bind.json';
export function migrate(raw) {
    const out = {};
    for (const [qq, v] of Object.entries(raw || {})) {
        if (!v || typeof v !== 'object')
            continue;
        const e = v;
        if (e.bindings && typeof e.bindings === 'object') {
            out[qq] = e;
            continue;
        }
        const uid = String(e.uid || '').trim();
        if (!uid && !e.starCode)
            continue;
        const key = uid || `star_${e.starCode || Date.now()}`;
        out[qq] = {
            active: key,
            bindings: {
                [key]: {
                    gameName: e.gameName || e.nickname || '',
                    uid,
                    starCode: e.starCode || '',
                    nickname: e.nickname || '',
                    boundAt: e.boundAt || new Date().toISOString(),
                    updatedAt: e.updatedAt || new Date().toISOString(),
                },
            },
        };
    }
    return out;
}
export function loadStore() { return migrate(readJson(STORE, {})); }
export function saveStore(store) { writeJson(STORE, store); }
export function getActive(qq) {
    const entry = loadStore()[String(qq)];
    if (!entry)
        return null;
    const b = entry.bindings?.[entry.active];
    if (!b)
        return null;
    return { qq: String(qq), ...b, nickname: b.nickname || b.gameName || '' };
}
export function getEntry(qq) { return loadStore()[String(qq)] || null; }
//# sourceMappingURL=accountStore.js.map