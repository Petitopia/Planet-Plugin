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
 * 注册功能模块到帮助系统，新增 app 后无需手改帮助模板即可收录
 */
export function registerHelpModule(mod: HelpModule): void {
  modules.set(mod.id, mod)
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
