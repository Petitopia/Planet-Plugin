import { rulePrefix } from './common.js'

export class PetitPlugin extends plugin {
  /**
   * 移除插件指令前缀，返回原始消息内容
   */
  parseMsgPrefix() {
    return this.e.msg?.replace(new RegExp(rulePrefix), '').trim()
  }
}
