import path from 'path'
import { fileURLToPath } from 'url'

/** 获取当前模块的 URL */
const metaUrl = import.meta.url

/** 将 URL 转换为文件路径 */
const metaPath = fileURLToPath(new URL(metaUrl))

/** 插件路径 */
export const pluginPath = path.join(metaPath, '../../../')

/** Yunzai 根目录 */
export const yunzaiPath = path.join(pluginPath, '../..')

/** 插件源码路径 */
export const srcPath = path.join(pluginPath, 'src')

/** 构建后路径 */
export const distPath = path.join(pluginPath, 'dist')

/** apps 路径 */
export const appPath = path.join(distPath, 'apps')

/** 插件名 */
export const pluginName = path.basename(pluginPath)

/** resources 路径 */
export const resourcesPath = path.join(pluginPath, 'resources')

/** config 路径 */
export const configPath = path.join(pluginPath, 'config')

/** 默认配置路径 */
export const defPath = path.join(pluginPath, 'defSet')

/** data 路径（Yunzai 根目录 data/Planet-Plugin） */
export const dataPath = path.join(yunzaiPath, 'data', pluginName)
