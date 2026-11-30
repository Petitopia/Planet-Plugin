const modules = new Map();
export function registerHelpModule(mod) {
    modules.set(mod.id, mod);
}
export function getHelpModules(includeAdmin = false) {
    return [...modules.values()]
        .filter(m => includeAdmin || !m.adminOnly)
        .sort((a, b) => a.priority - b.priority);
}
export function getHelpModuleByName(name, includeAdmin = false) {
    const q = (name || '').trim().toLowerCase();
    if (!q)
        return undefined;
    return getHelpModules(includeAdmin).find(m => m.id.toLowerCase() === q || m.title.toLowerCase().includes(q));
}
//# sourceMappingURL=helpRegistry.js.map