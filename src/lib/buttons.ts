import settings from './settings.js'

export interface ButtonItem {
  text: string
  callback: string
  toCallback: true
  permission: string
}

/**
 * QQBot 交互按钮构造器（参考 ZZZ-Plugin PanelButtons，非 QQBot 环境自动回退）
 */
export class PlanetButtons {
  enabled: boolean
  userId: string

  constructor(e: any) {
    const bot = e?.bot
    this.userId = e?.user_id == null ? '' : String(e.user_id)
    const isGuild =
      Boolean(e?.isGuild) ||
      this.userId.startsWith('qg_') ||
      String(e?.group_id ?? '').startsWith('qg_')
    const cfgEnable = settings.getConfig('config')?.buttons?.enable ?? true
    this.enabled =
      Boolean(cfgEnable) &&
      bot?.adapter?.id === 'QQBot' &&
      !isGuild &&
      !e?.at &&
      Boolean(this.userId) &&
      typeof segment !== 'undefined' &&
      typeof (segment as any).button === 'function'
  }

  button(text: string, command: string, prefix = '#星布谷地'): ButtonItem {
    return {
      text,
      callback: `${prefix}${command}`,
      toCallback: true,
      permission: this.userId,
    }
  }

  make(rows: ButtonItem[][]): any {
    if (!this.enabled || !rows.length) return undefined
    const filtered = rows.filter(r => r.length > 0)
    if (!filtered.length) return undefined
    return (segment as any).button?.(...filtered)
  }

  /**
   * 组队/寄售/求购等发布后的撤销按钮
   */
  revoke(label: string, command: string): any {
    if (!this.enabled || /[\r\n]/.test(command)) return undefined
    return this.make([[this.button(label, command)]])
  }

  /**
   * 列表/菜单快捷按钮（最多 5 行，每行 2 个）
   */
  quickActions(items: { text: string; command: string }[]): any {
    if (!this.enabled || !items.length) return undefined
    const rows: ButtonItem[][] = []
    for (const item of items.slice(0, 10)) {
      if (!item.text || !item.command || /[\r\n]/.test(item.command)) continue
      if (rows.length === 0 || rows[rows.length - 1].length >= 2) {
        rows.push([])
      }
      rows[rows.length - 1].push(this.button(item.text, item.command))
    }
    return this.make(rows)
  }
}

export function appendButtons(msg: any, buttons: any): any {
  if (!msg) return msg
  return buttons ? [msg, buttons] : msg
}
