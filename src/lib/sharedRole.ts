export const HYG_GAME_KEY = 'pet'

/** Check whether a genshin NoteUser/MysUser actually supports the `pet` game key instead of aliasing it to `gs`. */
export function supportsHygGameKey(target: any): boolean {
  return typeof target?.gameKey !== 'function' || target.gameKey(HYG_GAME_KEY) === HYG_GAME_KEY
}

/** Read the selected role without letting NoteUser persist a default selection. */
export function readSelectedHygRole(noteUser: any) {
  if (!supportsHygGameKey(noteUser)) return null
  const uid = String((typeof noteUser?.getGameDs === 'function'
    ? noteUser.getGameDs(HYG_GAME_KEY)?.uid
    : noteUser?.getUid?.(HYG_GAME_KEY)) || '').trim()
  if (!/^\d+$/.test(uid) || /^0+$/.test(uid)) return null
  const data = noteUser?.getUidData?.(uid, HYG_GAME_KEY)
  return { uid, data }
}

export async function loadNoteUser(qq: string) {
  try {
    const noteUserPath = '../../../genshin/model/mys/NoteUser.js'
    const { default: NoteUser } = await import(noteUserPath)
    return await NoteUser?.create?.(qq)
  } catch {
    // Standalone installations need not have genshin installed.
    return null
  }
}

/** Community operations use only role identity, not a Cookie or a 米游社 API call. */
export async function resolveSharedHygIdentity(e: any, qq: string) {
  const eventRole = String(e?.user_id || '') === qq ? readSelectedHygRole(e?.user) : null
  const role = eventRole || readSelectedHygRole(await loadNoteUser(qq))
  if (!role) return null
  return { uid: role.uid, gameName: String(role.data?.nickname || '').trim() }
}
