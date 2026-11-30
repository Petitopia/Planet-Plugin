import settings from './settings.js'

export interface ModerationResult {
  allowed: boolean
  reviewRequired: boolean
  reason?: string
  hitWord?: string
  whitelisted?: boolean
}

const CONTACT_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: '手机号', regex: /(?<!\d)1[3-9]\d{9}(?!\d)/ },
  { label: '微信号/QQ联系方式', regex: /(?:wx|vx|微信|v信|加q|qq号?|企鹅)\s*[:：]?\s*[a-zA-Z0-9_-]{5,}/i },
  { label: '外部链接', regex: /https?:\/\/[^\s]+/i },
]

const ALLOWED_OFFICIAL_HOSTS = new Set([
  'planet.mihoyo.com',
  'act.mihoyo.com',
  'mhyurl.cn',
  'www.miyoushe.com',
  'miyoushe.com',
])

/**
 * 文本内容安全过滤：
 * 1. 检查隐私联系方式（若禁止）
 * 2. 检查风险词（命中则进入人工审核队列，不允许直推）
 * 3. 检查速播报白名单（未命中风险词且命中白名单则标记 whitelisted）
 */
export function moderateText(
  text: string,
  options: { blockContacts?: boolean; forceReview?: boolean } = {}
): ModerationResult {
  const content = (text || '').trim()
  if (!content) {
    return { allowed: false, reviewRequired: false, reason: '内容不能为空' }
  }

  if (options.blockContacts) {
    for (const pat of CONTACT_PATTERNS) {
      if (pat.regex.test(content)) {
        return {
          allowed: false,
          reviewRequired: false,
          reason: `内容疑似包含${pat.label}，为保护隐私已拦截`,
        }
      }
    }
  }

  const cfg = settings.getConfig('config')
  const riskWords = cfg?.safety?.riskWords || []
  const whitelistWords = cfg?.safety?.whitelistWords || []

  const lower = content.toLowerCase()
  for (const w of riskWords) {
    if (w && lower.includes(w.toLowerCase())) {
      return {
        allowed: true,
        reviewRequired: true,
        hitWord: w,
        reason: `命中风险词「${w}」，已转入人工审核队列`,
      }
    }
  }

  if (options.forceReview) {
    return {
      allowed: true,
      reviewRequired: true,
      reason: '该栏目启用全量内容审核，已进入待审队列',
    }
  }

  const whitelisted = whitelistWords.some(w => w && lower.includes(w.toLowerCase()))
  return {
    allowed: true,
    reviewRequired: false,
    whitelisted,
  }
}

/**
 * 校验邀请码跳转链接是否为官方域名
 */
export function isOfficialPlanetUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    return u.protocol === 'https:' && ALLOWED_OFFICIAL_HOSTS.has(u.hostname.toLowerCase())
  } catch {
    return false
  }
}

/**
 * 校验邀请码格式（6-16 位字母数字与连字符）
 */
export function validateShareCode(code: string): { ok: boolean; normalized: string; reason?: string } {
  const normalized = (code || '').trim().toUpperCase()
  if (!/^[A-Z0-9-]{6,16}$/.test(normalized)) {
    return {
      ok: false,
      normalized,
      reason: '邀请码格式无效：需为 6~16 位字母/数字/连字符（例：D96CUB8N）',
    }
  }
  return { ok: true, normalized }
}

/**
 * 校验星空码格式（仅大写字母和数字，用于直接拜访星球）
 * 注：公测前暂未确定具体位数，先放宽至 4~24 位大写字母和数字
 */
export function validateStarCode(code: string): { ok: boolean; normalized: string; reason?: string } {
  const normalized = (code || '').trim().toUpperCase()
  if (!/^[A-Z0-9]{4,24}$/.test(normalized)) {
    return {
      ok: false,
      normalized,
      reason: '星空码格式无效：仅支持大写字母和数字（例：AB12CD34）',
    }
  }
  return { ok: true, normalized }
}
