import fs from 'fs'
import path from 'path'
import { resourcesPath } from './path.js'

const CACHE_DIR = path.join(resourcesPath, 'images', 'cache')

/**
 * 获取本地或缓存图片，缺失时按需下载；失败返回空字符串以便模板回退占位图
 */
export async function ensureCachedImage(
  category: string,
  filename: string,
  remoteUrl?: string
): Promise<string> {
  const safeCategory = category.replace(/[^a-zA-Z0-9_-]/g, '_')
  const safeFile = path.basename(filename)
  const localDir = path.join(CACHE_DIR, safeCategory)
  const localPath = path.join(localDir, safeFile)

  if (fs.existsSync(localPath)) {
    return localPath
  }

  if (!remoteUrl) return ''

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(remoteUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Planet-Plugin/0.1.0' },
    })
    clearTimeout(timer)
    if (!res.ok) return ''
    const buf = Buffer.from(await res.arrayBuffer())
    if (!buf.length) return ''
    fs.mkdirSync(localDir, { recursive: true })
    fs.writeFileSync(localPath, buf)
    return localPath
  } catch {
    return ''
  }
}

/**
 * 清理下载缓存资源（不删除随插件分发的 common/images 与静态数据）
 */
export function clearAssetCache(): { deletedFiles: number } {
  if (!fs.existsSync(CACHE_DIR)) return { deletedFiles: 0 }
  let deletedFiles = 0
  const countFiles = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        countFiles(p)
      } else {
        deletedFiles++
      }
    }
  }
  countFiles(CACHE_DIR)
  fs.rmSync(CACHE_DIR, { recursive: true, force: true })
  return { deletedFiles }
}

export function getAssetCacheStats(): { files: number; bytes: number } {
  if (!fs.existsSync(CACHE_DIR)) return { files: 0, bytes: 0 }
  let files = 0
  let bytes = 0
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(p)
      } else {
        files++
        bytes += fs.statSync(p).size
      }
    }
  }
  walk(CACHE_DIR)
  return { files, bytes }
}
