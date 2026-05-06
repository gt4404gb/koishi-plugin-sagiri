import { Context, Logger } from 'koishi'
import { Config, TagMatchResult } from './types'
import { lookupCache, saveCache } from './cache'

const SYSTEM_PROMPT = `你是 yande.re 图站的标签匹配助手。将用户的中文自然语言查询转换为 yande.re 搜索标签。

规则：
1. 角色名使用下划线格式：炮姐→misaka_mikoto，茵蒂克丝→index，saber→saber_(fate)
2. 概念映射到多个相关标签：黑丝→["thighhighs","black_legwear"]，白丝→["white_thighhighs","white_legwear"]
3. 泛化请求（如"来个色色的图"、"涩图"）使用 strategy "random_high_score"，tags 留空
4. 具体角色/服饰/场景请求使用 strategy "tag_search"
5. rating 根据查询意图判断：明确要 R18 用 "explicit"，模糊用 "questionable"，无暗示用 "safe"
6. score_threshold 根据标签热门程度调整：冷门角色可降低到 10，热门概念保持 50 以上

只返回合法 JSON，不要 markdown 代码块，不要解释：
{"tags":["..."],"rating":"explicit","score_threshold":50,"strategy":"tag_search"}`

// LLM 返回的原始格式（snake_case）
interface LLMResponse {
  tags?: string[]
  rating?: string
  score_threshold?: number
  strategy?: string
}

export async function matchTags(
  ctx: Context,
  config: Config,
  query: string,
  logger: Logger,
): Promise<TagMatchResult> {
  // 1. 查缓存
  const cached = await lookupCache(ctx, query, config, logger)
  if (cached) return cached

  // 2. 调用 ChatLuna
  const modelName = config.model || (ctx as any).chatluna?.config?.defaultModel
  if (!modelName) {
    throw new Error('未配置 ChatLuna 模型，请在插件设置中指定模型名称')
  }

  logger.info('调用 ChatLuna 模型: %s, 查询: %s', modelName, query)

  let modelRef: any
  try {
    modelRef = await (ctx as any).chatluna.createChatModel(modelName)
  } catch (err: any) {
    throw new Error(`ChatLuna 模型创建失败: ${err?.message || err}`)
  }

  const model = modelRef?.value || modelRef
  if (!model?.invoke) {
    throw new Error('ChatLuna 模型实例无效')
  }

  const { HumanMessage, SystemMessage } = await import('@langchain/core/messages')
  let response: any
  try {
    response = await model.invoke([
      new SystemMessage(SYSTEM_PROMPT),
      new HumanMessage(query),
    ])
  } catch (err: any) {
    throw new Error(`LLM 调用失败: ${err?.message || err}`)
  }

  const content = typeof response?.content === 'string'
    ? response.content
    : Array.isArray(response?.content)
      ? response.content.find((c: any) => c.type === 'text')?.text || JSON.stringify(response.content)
      : null

  if (!content) {
    throw new Error('LLM 返回内容为空')
  }

  logger.info('LLM 原始返回: %s', content)

  // 3. 解析 JSON
  let parsed: LLMResponse
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (!jsonMatch) throw new Error('未找到 JSON')
    parsed = JSON.parse(jsonMatch[0])
  } catch {
    logger.warn('LLM 返回非 JSON，使用原始查询作为标签: %s', content)
    parsed = {
      tags: [query.replace(/\s+/g, '_').toLowerCase()],
      rating: config.defaultRating,
      score_threshold: config.minScore,
      strategy: 'tag_search',
    }
  }

  // 4. 校验并补全字段
  const result: TagMatchResult = {
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    rating: parsed.rating || config.defaultRating,
    scoreThreshold: parsed.score_threshold || config.minScore,
    strategy: parsed.strategy === 'random_high_score' ? 'random_high_score' : 'tag_search',
  }

  // 5. 存缓存
  await saveCache(ctx, query, result)

  return result
}
