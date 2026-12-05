export const rulePrefix = '^(?:planet(?![A-Za-z])|Planet(?![A-Za-z])|PLANET(?![A-Za-z])|p(?![A-Za-z])|P(?![A-Za-z])|#杏鲍菇|#星布谷地|#星布)'

export const DISCLAIMER_TEXT =
  '非官方玩家自制插件，仅供学习使用；数据来自官方公开信息与明确标注来源的测试期内容，以游戏内实际为准。'

export const TRADE_COMPLIANCE_TIP = '交易请在游戏内完成，谨防私下交易受骗'

/**
 * 规范化查询关键词
 */
export function normalizeQuery(input: string): string {
  return (input || '').trim().replace(/\s+/g, ' ')
}

/**
 * 将优先级钳制在 0-100 整数区间
 */
export function clampPriority(priority: number): number {
  const num = Number(priority)
  if (!Number.isFinite(num)) return 0
  return Math.max(0, Math.min(100, Math.round(num)))
}

/**
 * 格式化时间
 */
export function formatTime(dateInput: Date | string | number = new Date()): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(d.getTime())) return String(dateInput)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/**
 * 格式化简短月日时间
 */
export function formatShortTime(dateInput: Date | string | number = new Date()): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(d.getTime())) return String(dateInput)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * 生成短 ID
 */
export function shortId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 7)
  const ts = Date.now().toString(36).slice(-4)
  return `${prefix}_${ts}${rand}`
}

/**
 * 文本转义，防止简单 HTML 注入
 */
export function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
