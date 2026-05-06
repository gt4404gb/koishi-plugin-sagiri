import { Context, Logger } from 'koishi'
import { Config, TagMatchResult } from './types'
import { lookupCache, saveCache } from './cache'
import { ALIASES, validateTag } from './tags'

const SYSTEM_PROMPT = `你是 yande.re 图站的标签匹配助手。将用户的中文自然语言查询转换为 yande.re 搜索标签。

## 核心规则
- 你必须返回 yande.re 上真实存在的标签，不能编造标签
- tags 最多 1-2 个。yande.re 多标签是 AND 关系，标签越多结果越少
- 泛化请求（"来个色色的图"）用 strategy "random_high_score"，tags 留空
- 具体角色/服饰/场景用 strategy "tag_search"

## 角色标签命名规则（重要）
角色标签格式是「角色名的英文全名」，用下划线连接，不要用职阶/称号/别名：
- 玛修→mash_kyrielight（不是 shielder）
- saber→saber_(fate)（带作品前缀消歧义）
- 炮姐/御坂美琴→misaka_mikoto
- 英梨梨→sawamura_spencer_eriri
- 雷姆→rem_(re:zero)
- 初音未来→hatsune_miku
- 如果不确定角色全名，用角色的日文罗马音全名

## 常见中文→yande.re 标签映射（必须使用这些真实标签）
服饰/穿着：
  黑丝/白丝/过膝袜→thighhighs（yande.re 没有颜色变体如 black_thighhighs，统一用 thighhighs）
  连裤袜/裤袜→pantyhose | 黑色连裤袜→pantyhose
  巨乳→large_breasts | 平胸→flat_chest | 萝莉→loli
  女仆→maid | 制服→uniform | 水手服→sailor_dress
  泳装→swimsuit | 比基尼→bikini | 兔女郎→bunny_suit
  眼镜→glasses | 婚纱/嫁衣→wedding_dress | 和服→kimono
  哥特萝莉→gothic_lolita | 护士→nurse | 女子泳装→school_swimsuit

属性/概念：
  银发→silver_hair | 金发→blonde_hair | 双马尾→twintails
  单马尾→ponytail | 兽耳→animal_ears | 猫耳→cat_ears
  傲娇→tsundere | 天使→angel

## 输出格式
只返回合法 JSON，不要 markdown 代码块，不要解释：
{"tags":["..."],"rating":"explicit","score_threshold":50,"strategy":"tag_search"}

rating: 明确R18用"explicit"，模糊用"questionable"，无暗示用"safe"
score_threshold: 冷门角色降到10，热门保持50+`

// LLM 返回的原始格式（snake_case）
interface LLMResponse {
  tags?: string[]
  rating?: string
  score_threshold?: number
  strategy?: string
}

const MAX_LLM_RETRIES = 2

async function callLLM(model: any, messages: any[]): Promise<string> {
  const response = await model.invoke(messages)
  const content = typeof response?.content === 'string'
    ? response.content
    : Array.isArray(response?.content)
      ? response.content.find((c: any) => c.type === 'text')?.text || JSON.stringify(response.content)
      : null
  if (!content) throw new Error('LLM 返回内容为空')
  return content
}

function parseLLMResponse(content: string, query: string, config: Config): TagMatchResult {
  let parsed: LLMResponse
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (!jsonMatch) throw new Error('未找到 JSON')
    parsed = JSON.parse(jsonMatch[0])
  } catch {
    return {
      tags: [query.replace(/\s+/g, '_').toLowerCase()],
      rating: config.defaultRating,
      scoreThreshold: config.minScore,
      strategy: 'tag_search' as const,
    }
  }
  return {
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    rating: parsed.rating || config.defaultRating,
    scoreThreshold: parsed.score_threshold || config.minScore,
    strategy: parsed.strategy === 'random_high_score' ? 'random_high_score' as const : 'tag_search' as const,
  }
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

  // 2. 查预设映射（跳过 LLM）
  const alias = ALIASES[query]
  if (alias) {
    logger.info('命中预设映射: %s → %s', query, alias.tags.join(', '))
    await saveCache(ctx, query, alias)
    return alias
  }

  // 3. 调用 ChatLuna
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

  // 4. LLM 调用 + 验证 + 重试循环
  let messages: any[] = [new SystemMessage(SYSTEM_PROMPT), new HumanMessage(query)]
  let result: TagMatchResult | null = null

  for (let attempt = 0; attempt <= MAX_LLM_RETRIES; attempt++) {
    let content: string
    try {
      content = await callLLM(model, messages)
    } catch (err: any) {
      throw new Error(`LLM 调用失败: ${err?.message || err}`)
    }

    logger.info('LLM 原始返回 (第 %d 次): %s', attempt + 1, content)
    result = parseLLMResponse(content, query, config)

    // 验证每个标签
    const invalidTags: string[] = []
    const allAlternatives: string[] = []
    const replacements: Record<string, string> = {}

    for (const tag of result.tags) {
      const v = await validateTag(ctx, config, tag, logger)
      if (!v.valid) {
        if (v.alternatives.length > 0) {
          replacements[tag] = v.alternatives[0]
          allAlternatives.push(...v.alternatives)
          logger.info('标签 %s 不存在，替换为 %s (候选: %s)', tag, v.alternatives[0], v.alternatives.join(', '))
        } else {
          invalidTags.push(tag)
          logger.warn('标签 %s 不存在且无替代', tag)
        }
      }
    }

    // 应用替换
    result.tags = result.tags.map(t => replacements[t] || t)

    // 如果有无法替换的标签，反馈给 LLM 重试
    const failedTags = [...invalidTags, ...Object.keys(replacements)]
    if (failedTags.length > 0 && attempt < MAX_LLM_RETRIES) {
      let feedback = `你返回的标签 ${JSON.stringify(failedTags)} 在 yande.re 上不存在或已被替换。`
      if (allAlternatives.length > 0) {
        const unique = [...new Set(allAlternatives)]
        feedback += ` yande.re 上存在的相似标签有: ${unique.join(', ')}。请优先从中选择。`
      }
      feedback += ' 记住：角色用英文全名不要加括号后缀（如 furina 不是 furina_(genshin_impact)）。'
      logger.info('反馈 LLM 重试: %s', feedback)
      messages = [
        new SystemMessage(SYSTEM_PROMPT),
        new HumanMessage(query),
        new HumanMessage(content),
        new HumanMessage(feedback),
      ]
      continue
    }

    // 所有标签通过验证，或达到重试上限
    break
  }

  // 5. 存缓存
  await saveCache(ctx, query, result!)

  return result!
}
