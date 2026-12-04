// @ts-nocheck
import { readJson, writeJson } from './storage.js'

const STORE = 'bind.json'

export function migrate(raw: any) {
  const out: any = {}
  for (const [qq, v] of Object.entries(raw || {})) {
    if (!v || typeof v !== 'object') continue
    const e: any = v
    if (e.bindings && typeof e.bindings === 'object') { out[qq] = e; continue }
    const uid = String(e.uid || '').trim()
    if (!uid && !e.starCode) continue
    const key = uid || `star_${e.starCode || Date.now()}`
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
    }
  }
  return out
}

export function loadStore() { return migrate(readJson(STORE, {})) }
export function saveStore(store: any) { writeJson(STORE, store) }

export function getActive(qq: any) {
  const entry = loadStore()[String(qq)]
  if (!entry) return null
  const b = entry.bindings?.[entry.active]
  if (!b) return null
  return { qq: String(qq), ...b, nickname: b.nickname || b.gameName || '' }
}

export function getEntry(qq: any) { return loadStore()[String(qq)] || null }

export interface MysBindData {
  cookie?: string
  mysUid?: string
  region?: string
  level?: number
  updatedAt?: string
}

export function getMysBind(qq: any): MysBindData | null {
  const entry = loadStore()[String(qq)]
  if (!entry?.mys || typeof entry.mys !== 'object') return null
  return entry.mys
}

export function setMysBind(qq: any, data: MysBindData) {
  const key = String(qq)
  const store = loadStore()
  const entry = store[key] || { active: '', bindings: {} }
  entry.mys = {
    ...(entry.mys || {}),
    ...data,
    updatedAt: new Date().toISOString(),
  }
  store[key] = entry
  saveStore(store)
  return entry.mys
}

export function clearMysBind(qq: any): boolean {
  const key = String(qq)
  const store = loadStore()
  const entry = store[key]
  if (!entry?.mys) return false
  delete entry.mys
  if (!Object.keys(entry.bindings || {}).length) {
    delete store[key]
  } else {
    store[key] = entry
  }
  saveStore(store)
  return true
}
