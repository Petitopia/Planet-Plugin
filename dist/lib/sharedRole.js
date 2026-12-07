export const HYG_GAME_KEY = 'pet';
export function supportsHygGameKey(target) {
    return typeof target?.gameKey !== 'function' || target.gameKey(HYG_GAME_KEY) === HYG_GAME_KEY;
}
export function readSelectedHygRole(noteUser) {
    if (!supportsHygGameKey(noteUser))
        return null;
    const uid = String((typeof noteUser?.getGameDs === 'function'
        ? noteUser.getGameDs(HYG_GAME_KEY)?.uid
        : noteUser?.getUid?.(HYG_GAME_KEY)) || '').trim();
    if (!/^\d+$/.test(uid) || /^0+$/.test(uid))
        return null;
    const data = noteUser?.getUidData?.(uid, HYG_GAME_KEY);
    return { uid, data };
}
export async function loadNoteUser(qq) {
    try {
        const noteUserPath = '../../../genshin/model/mys/NoteUser.js';
        const { default: NoteUser } = await import(noteUserPath);
        return await NoteUser?.create?.(qq);
    }
    catch {
        return null;
    }
}
export async function resolveSharedHygIdentity(e, qq) {
    const eventRole = String(e?.user_id || '') === qq ? readSelectedHygRole(e?.user) : null;
    const role = eventRole || readSelectedHygRole(await loadNoteUser(qq));
    if (!role)
        return null;
    return { uid: role.uid, gameName: String(role.data?.nickname || '').trim() };
}
//# sourceMappingURL=sharedRole.js.map