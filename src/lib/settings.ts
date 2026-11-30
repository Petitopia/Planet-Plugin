import type { Config } from '#interface'
import { configPath, dataPath, defPath, pluginName } from './path.js'
import chokidar from 'chokidar'
import YAML from 'yaml'
import path from 'path'
import fs from 'fs'

type files = keyof Config.KeyValue
type fileTypes = 'defSet' | 'config'

type filesData = {
  [key in files]: Config.KeyValue[key]
}

type watchType = {
  // @ts-ignore
  [key in fileTypes]: { [key in files]: chokidar.FSWatcher }
}

function logMark(msg: string) {
  if (typeof logger !== 'undefined') {
    logger.mark(msg)
  }
}

function logError(msg: string, err?: unknown) {
  if (typeof logger !== 'undefined') {
    logger.error(msg, err)
  } else {
    console.error(msg, err)
  }
}

class Setting {
  defPath: string
  configPath: string
  defSet: filesData
  config: filesData
  dataPath: string
  data: Record<string, any>
  watcher: watchType
  private changeHandlers: Partial<Record<files, () => void>>

  constructor() {
    this.defPath = defPath
    this.defSet = {} as filesData
    this.configPath = configPath
    this.config = {} as filesData
    this.dataPath = dataPath
    this.data = {}
    this.watcher = { config: {}, defSet: {} } as watchType
    this.changeHandlers = {}
    this.initCfg()
  }

  /** 注册配置变更回调 */
  onChange(app: files, handler: () => void) {
    this.changeHandlers[app] = handler
  }

  /** 初始化配置 */
  initCfg() {
    if (!fs.existsSync(this.defPath)) return
    const filesList = fs
      .readdirSync(this.defPath)
      .filter(file => file.endsWith('.yaml'))
    if (!fs.existsSync(this.configPath)) {
      fs.mkdirSync(this.configPath, { recursive: true })
    }
    for (const file of filesList) {
      if (!fs.existsSync(path.join(this.configPath, file))) {
        fs.copyFileSync(
          path.join(this.defPath, file),
          path.join(this.configPath, file)
        )
      }
      this.watch(
        path.join(this.configPath, file),
        file.replace('.yaml', '') as files,
        'config'
      )
    }
  }

  /** 合并全部配置（供锅巴面板读取） */
  merge(): Record<string, any> {
    const sets: Record<string, any> = {}
    if (!fs.existsSync(this.defPath)) return sets
    const appsConfig = fs
      .readdirSync(this.defPath)
      .filter(file => file.endsWith('.yaml'))
    for (const appConfig of appsConfig) {
      const filename = appConfig.replace(/\.yaml$/g, '').trim() as files
      sets[filename] = this.getConfig(filename)
    }
    return sets
  }

  /** 解析并写入全部配置（供锅巴面板保存） */
  analysis(configObj: Record<string, any>) {
    for (const key of Object.keys(configObj)) {
      this.setConfig(key as files, configObj[key])
    }
  }

  /** 读取 data 目录下 YAML 文件 */
  getData(filepath: string, filename: string): any {
    const targetFile = `${filename}.yaml`
    const fullDir = path.join(this.dataPath, filepath)
    const fullPath = path.join(fullDir, targetFile)
    try {
      if (!fs.existsSync(fullPath)) return false
      return YAML.parse(fs.readFileSync(fullPath, 'utf8'))
    } catch (error) {
      logError(`[${pluginName}] [${targetFile}] 读取失败`, error)
      return false
    }
  }

  /** 写入 data 目录下 YAML 文件 */
  setData(filepath: string, filename: string, data: unknown): boolean {
    const targetFile = `${filename}.yaml`
    const fullDir = path.join(this.dataPath, filepath)
    try {
      if (!fs.existsSync(fullDir)) {
        fs.mkdirSync(fullDir, { recursive: true })
      }
      fs.writeFileSync(path.join(fullDir, targetFile), YAML.stringify(data), 'utf8')
      return true
    } catch (error) {
      logError(`[${pluginName}] [${targetFile}] 写入失败`, error)
      return false
    }
  }

  /** 获取默认配置 */
  getDefSet<T extends files>(app: T): Config.KeyValue[T] {
    return this.getYaml(app, 'defSet')
  }

  /** 兼容 ZZZ-Plugin 命名 */
  getdefSet<T extends files>(app: T): Config.KeyValue[T] {
    return this.getDefSet(app)
  }

  /** 获取用户配置（深层兜底 defSet） */
  getConfig<T extends files>(app: T): Config.KeyValue[T] {
    const def = this.getDefSet(app) as Record<string, any>
    const cfg = this.getYaml(app, 'config') as Record<string, any>
    return deepMerge({}, def, cfg) as Config.KeyValue[T]
  }

  /** 更新整份配置文件 */
  setConfig<T extends files>(app: T, obj: Partial<Config.KeyValue[T]>): boolean {
    const current = this.getConfig(app) as Record<string, any>
    const merged = deepMerge({}, current, obj as Record<string, any>)
    return this.setYaml(app, 'config', merged)
  }

  /** 更新单个一级配置键 */
  setSingleConfig<T extends files>(app: T, key: string, value: any): boolean {
    const current = this.getConfig(app) as Record<string, any>
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      current[key] = deepMerge({}, current[key] || {}, value)
    } else {
      current[key] = value
    }
    return this.setYaml(app, 'config', current)
  }

  /** 向配置数组字段追加项 */
  addArrayleConfig<T extends files>(app: T, key: string, value: any): boolean {
    const current = this.getConfig(app) as Record<string, any>
    const list = Array.isArray(current[key]) ? [...current[key]] : []
    if (!list.includes(value)) list.push(value)
    current[key] = list
    return this.setYaml(app, 'config', current)
  }

  /** 从配置数组字段移除项 */
  removeArrayleConfig<T extends files>(app: T, key: string, value: any): boolean {
    const current = this.getConfig(app) as Record<string, any>
    if (!Array.isArray(current[key])) return false
    current[key] = current[key].filter((item: any) => item !== value)
    return this.setYaml(app, 'config', current)
  }

  /** 写入 YAML 文件 */
  setYaml(app: files, type: fileTypes, obj: unknown): boolean {
    const file = this.getFilePath(app, type)
    try {
      const dir = path.dirname(file)
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }
      fs.writeFileSync(file, YAML.stringify(obj), 'utf8')
      this[type][app] = obj as any
      this.changeHandlers[app]?.()
      return true
    } catch (error) {
      logError(`[${pluginName}] [${app}] 写入失败`, error)
      return false
    }
  }

  /** 读取 YAML 文件 */
  getYaml<T extends files>(app: T, type: fileTypes): Config.KeyValue[T] {
    const file = this.getFilePath(app, type)
    if (this[type][app]) return this[type][app]
    try {
      if (!fs.existsSync(file)) return {} as Config.KeyValue[T]
      this[type][app] = YAML.parse(fs.readFileSync(file, 'utf8')) || {}
    } catch (error) {
      logError(`[${pluginName}] 读取配置 [${app}] 失败`, error)
      return {} as Config.KeyValue[T]
    }
    this.watch(file, app, type)
    return this[type][app]
  }

  /** 获取文件路径 */
  getFilePath(app: files, type: fileTypes): string {
    const appFilename = `${app}.yaml`
    if (type === 'defSet') {
      return path.join(this.defPath, appFilename)
    }
    const target = path.join(this.configPath, appFilename)
    const defTarget = path.join(this.defPath, appFilename)
    if (!fs.existsSync(target) && fs.existsSync(defTarget)) {
      try {
        if (!fs.existsSync(this.configPath)) {
          fs.mkdirSync(this.configPath, { recursive: true })
        }
        fs.copyFileSync(defTarget, target)
      } catch (error) {
        logError(`[${pluginName}] 缺失默认文件 [${app}]`, error)
      }
    }
    return target
  }

  /** 监听配置文件变更 */
  watch(file: string, app: files, type: fileTypes) {
    if (this.watcher[type][app]) return
    if (!fs.existsSync(file)) return
    const watcher = chokidar.watch(file, { ignoreInitial: true })
    watcher.on('change', () => {
      delete this[type][app]
      logMark(`[${pluginName}][修改配置文件][${type}][${app}]`)
      this.changeHandlers[app]?.()
    })
    this.watcher[type][app] = watcher
  }

  /** 关闭所有文件监听（测试清理用） */
  async closeWatchers() {
    for (const group of ['config', 'defSet'] as const) {
      for (const key of Object.keys(this.watcher[group]) as files[]) {
        await this.watcher[group][key]?.close()
        delete this.watcher[group][key]
      }
    }
  }
}

function isPlainObject(v: unknown): v is Record<string, any> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

function deepMerge(target: Record<string, any>, ...sources: Record<string, any>[]): Record<string, any> {
  for (const src of sources) {
    if (!isPlainObject(src)) continue
    for (const [k, v] of Object.entries(src)) {
      if (isPlainObject(v) && isPlainObject(target[k])) {
        target[k] = deepMerge({ ...target[k] }, v)
      } else {
        target[k] = v
      }
    }
  }
  return target
}

export default new Setting()
