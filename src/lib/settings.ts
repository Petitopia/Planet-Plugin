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

class Setting {
  defPath: string
  configPath: string
  defSet: filesData
  config: filesData
  dataPath: string
  data: Record<string, any>
  watcher: watchType

  constructor() {
    this.defPath = defPath
    this.defSet = {} as filesData
    this.configPath = configPath
    this.config = {} as filesData
    this.dataPath = dataPath
    this.data = {}
    this.watcher = { config: {}, defSet: {} } as watchType
    this.initCfg()
  }

  /** 初始化配置 */
  initCfg() {
    if (!fs.existsSync(this.defPath)) return
    const files = fs
      .readdirSync(this.defPath)
      .filter(file => file.endsWith('.yaml'))
    if (!fs.existsSync(this.configPath)) {
      fs.mkdirSync(this.configPath, { recursive: true })
    }
    for (const file of files) {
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

  /** 获取默认配置 */
  getDefSet<T extends files>(app: T): Config.KeyValue[T] {
    return this.getYaml(app, 'defSet')
  }

  /** 获取用户配置 */
  getConfig<T extends files>(app: T): Config.KeyValue[T] {
    return {
      ...this.getDefSet(app),
      ...this.getYaml(app, 'config'),
    }
  }

  /** 读取 YAML 文件 */
  getYaml<T extends files>(app: T, type: fileTypes): Config.KeyValue[T] {
    const file = this.getFilePath(app, type)
    if (this[type][app]) return this[type][app]
    try {
      this[type][app] = YAML.parse(fs.readFileSync(file, 'utf8')) || {}
    } catch (error) {
      logger.error(`[${pluginName}] 读取配置 [${app}] 失败`, error)
      return {} as Config.KeyValue[T]
    }
    this.watch(file, app, type)
    return this[type][app]
  }

  /** 获取文件路径 */
  getFilePath(app: files, type: fileTypes): string {
    return type === 'defSet'
      ? path.join(this.defPath, `${app}.yaml`)
      : path.join(this.configPath, `${app}.yaml`)
  }

  /** 监听配置文件变更 */
  watch(file: string, app: files, type: fileTypes) {
    if (this.watcher[type][app]) return
    const watcher = chokidar.watch(file)
    watcher.on('change', () => {
      delete this[type][app]
      logger.mark(`[${pluginName}][修改配置文件][${type}][${app}]`)
    })
    this.watcher[type][app] = watcher
  }
}

export default new Setting()
