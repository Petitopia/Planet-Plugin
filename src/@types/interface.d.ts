export type * from './yunzai/global.d.ts'
export type * from './yunzai/message.d.ts'

/** 插件配置 */
export namespace Config {
  export interface KeyValue {
    config: config
    priority: priority
  }

  export interface config {
    render: {
      /** 渲染精度 */
      scale: number
    }
    query: {
      /** 允许查询他人信息 */
      others: boolean
    }
    update: {
      /** 自动查询更新 */
      autoCheck: boolean
      /** 自动查询更新Cron表达式 */
      cron: string
    }
  }

  export interface priority {
    /** 帮助 */
    help: number
  }
}
