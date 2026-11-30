import fs from 'fs'
import path from 'path'
import { dataPath } from './path.js'

/**
 * 原子读取 JSON 文件，不存在或损坏时返回 fallback
 */
export function readJson<T>(relativePath: string, fallback: T): T {
  const fullPath = path.isAbsolute(relativePath)
    ? relativePath
    : path.join(dataPath, relativePath)
  try {
    if (!fs.existsSync(fullPath)) return fallback
    const raw = fs.readFileSync(fullPath, 'utf8')
    if (!raw.trim()) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/**
 * 原子写入 JSON 文件（写临时文件后重命名）
 */
export function writeJson(relativePath: string, data: unknown): boolean {
  const fullPath = path.isAbsolute(relativePath)
    ? relativePath
    : path.join(dataPath, relativePath)
  try {
    const dir = path.dirname(fullPath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    const tmpPath = `${fullPath}.${process.pid}.${Date.now()}.tmp`
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8')
    fs.renameSync(tmpPath, fullPath)
    return true
  } catch (err) {
    if (typeof logger !== 'undefined') {
      logger.error(`[Planet-Plugin] 写入 JSON 失败: ${relativePath}`, err)
    }
    return false
  }
}

export interface CacheEnvelope<T> {
  cachedAt: number
  fetchedAt: string
  data: T
}

export function readCache<T>(sourceId: string, key: string, maxAgeSec = 0): CacheEnvelope<T> | null {
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_')
  const env = readJson<CacheEnvelope<T> | null>(`cache/${sourceId}/${safeKey}.json`, null)
  if (!env) return null
  if (maxAgeSec > 0 && Date.now() - env.cachedAt > maxAgeSec * 1000) {
    return null
  }
  return env
}

export function writeCache<T>(sourceId: string, key: string, data: T): void {
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_')
  const env: CacheEnvelope<T> = {
    cachedAt: Date.now(),
    fetchedAt: new Date().toISOString(),
    data,
  }
  writeJson(`cache/${sourceId}/${safeKey}.json`, env)
}

/**
 * 内存级双层限频器（按用户 QQ + 按群）
 */
const rateBuckets = new Map<string, number>()

export function checkCooldown(
  scope: string,
  userId: string,
  groupId: string | undefined,
  cooldownSec: number
): { ok: boolean; waitSec: number } {
  if (cooldownSec <= 0) return { ok: true, waitSec: 0 }
  const now = Date.now()
  const userKey = `${scope}:u:${userId}`
  const lastUser = rateBuckets.get(userKey) || 0
  const userDiff = (now - lastUser) / 1000
  if (userDiff < cooldownSec) {
    return { ok: false, waitSec: Math.ceil(cooldownSec - userDiff) }
  }
  if (groupId) {
    const groupKey = `${scope}:g:${groupId}`
    const lastGroup = rateBuckets.get(groupKey) || 0
    const groupCooldown = Math.max(2, Math.floor(cooldownSec / 3))
    const groupDiff = (now - lastGroup) / 1000
    if (groupDiff < groupCooldown) {
      return { ok: false, waitSec: Math.ceil(groupCooldown - groupDiff) }
    }
  }
  return { ok: true, waitSec: 0 }
}

export function touchCooldown(scope: string, userId: string, groupId?: string): void {
  const now = Date.now()
  rateBuckets.set(`${scope}:u:${userId}`, now)
  if (groupId) {
    rateBuckets.set(`${scope}:g:${groupId}`, now)
  }
}

export interface AuditLogEntry {
  action: string
  domain: string
  actorQq: string
  groupId?: string
  detail: string
  createdAt: string
}

export function appendAuditLog(entry: Omit<AuditLogEntry, 'createdAt'>): void {
  const logs = readJson<AuditLogEntry[]>('audit.log.json', [])
  logs.unshift({
    ...entry,
    createdAt: new Date().toISOString(),
  })
  if (logs.length > 500) {
    logs.length = 500
  }
  writeJson('audit.log.json', logs)
}
