export interface HelpItem {
  title: string
  desc: string
  commands: string[]
  needBind?: boolean
  adminOnly?: boolean
}

export interface HelpModule {
  id: string
  title: string
  icon: string
  priority: number
  adminOnly?: boolean
  items: HelpItem[]
}

const modules = new Map<string, HelpModule>()

/**
 * 注册功能模块到帮助系统；相同 id 的模块会自动合并 items，避免重复条目
 */
export function registerHelpModule(mod: HelpModule): void {
  const existing = modules.get(mod.id)
  if (!existing) {
    modules.set(mod.id, { ...mod, items: [...mod.items] })
    return
  }
  const seen = new Set(existing.items.map(it => it.title))
  for (const item of mod.items) {
    if (!seen.has(item.title)) {
      existing.items.push(item)
      seen.add(item.title)
    }
  }
}

export function getHelpModules(includeAdmin = false): HelpModule[] {
  return [...modules.values()]
    .filter(m => includeAdmin || !m.adminOnly)
    .sort((a, b) => a.priority - b.priority)
}

export function getHelpModuleByName(name: string, includeAdmin = false): HelpModule | undefined {
  const q = (name || '').trim().toLowerCase()
  if (!q) return undefined
  return getHelpModules(includeAdmin).find(
    m => m.id.toLowerCase() === q || m.title.toLowerCase().includes(q)
  )
}
