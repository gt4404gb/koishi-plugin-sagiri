import { Schema } from 'koishi'

export interface Config {
  model: string
  proxy: string
  dnsOverride: string
  defaultRating: 'safe' | 'questionable' | 'explicit'
  minScore: number
  minResolution: number
  maxImages: number
  cacheExpiry: number
  enableCache: boolean
}

export const Config: Schema<Config> = Schema.object({
  model: Schema.string()
    .description('ChatLuna 模型名称（留空使用 ChatLuna 默认模型）'),
  proxy: Schema.string()
    .description('代理地址，如 http://127.0.0.1:1087（用于访问 yande.re）'),
  dnsOverride: Schema.string()
    .description('DNS 覆盖，格式: yande.re:443:IP地址（代理的备选方案）'),
  defaultRating: Schema.union([
    Schema.const('safe').description('全年龄'),
    Schema.const('questionable').description('R15'),
    Schema.const('explicit').description('R18'),
  ]).default('safe').description('默认评级'),
  minScore: Schema.number()
    .default(50)
    .min(0).max(500)
    .description('最低评分阈值'),
  minResolution: Schema.number()
    .default(800)
    .min(0)
    .description('最小宽度（像素）'),
  maxImages: Schema.number()
    .default(3)
    .min(1).max(10)
    .description('每次最大返回图片数'),
  cacheExpiry: Schema.number()
    .default(168)
    .min(1)
    .description('缓存过期时间（小时）'),
  enableCache: Schema.boolean()
    .default(true)
    .description('启用查询缓存'),
})

/** LLM 返回的标签匹配结果 */
export interface TagMatchResult {
  tags: string[]
  rating: string
  scoreThreshold: number
  strategy: 'tag_search' | 'random_high_score'
}

/** yande.re API 返回的帖子 */
export interface YanderePost {
  id: number
  tags: string
  file_url: string
  sample_url: string
  preview_url: string
  score: number
  rating: string
  width: number
  height: number
  file_size: number
  file_ext: string
}

/** 数据库缓存条目 */
export interface TagCacheEntry {
  id: number
  query: string
  tags: string
  rating: string
  scoreThreshold: number
  strategy: string
  hitCount: number
  createdAt: Date
  updatedAt: Date
}
