import { Context, Logger } from 'koishi'
import { Config, TagMatchResult } from './types'

const TABLE = 'sagiri_tag_validate'
const db = (ctx: Context) => (ctx.database as any)

/** 常用中文查询→标签精准映射，跳过 LLM 直接返回 */
export const ALIASES: Record<string, TagMatchResult> = {
  // 服饰/穿着（yande.re 没有 black_thighhighs/white_thighhighs，只有 thighhighs）
  '黑丝': { tags: ['thighhighs'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '白丝': { tags: ['thighhighs'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '过膝袜': { tags: ['thighhighs'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '连裤袜': { tags: ['pantyhose'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '黑连裤袜': { tags: ['pantyhose'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '巨乳': { tags: ['large_breasts'], rating: 'questionable', scoreThreshold: 50, strategy: 'tag_search' },
  '平胸': { tags: ['flat_chest'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '萝莉': { tags: ['loli'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '女仆': { tags: ['maid'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '泳装': { tags: ['swimsuit'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '比基尼': { tags: ['bikini'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '眼镜': { tags: ['glasses'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '和服': { tags: ['kimono'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '兔女郎': { tags: ['bunny_suit'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '水手服': { tags: ['sailor_dress'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '制服': { tags: ['uniform'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '护士': { tags: ['nurse'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '婚纱': { tags: ['wedding_dress'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '哥特萝莉': { tags: ['gothic_lolita'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  // 属性/发型
  '银发': { tags: ['silver_hair'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '金发': { tags: ['blonde_hair'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '双马尾': { tags: ['twintails'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '单马尾': { tags: ['ponytail'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '猫耳': { tags: ['cat_ears'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '兽耳': { tags: ['animal_ears'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '天使': { tags: ['angel'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  // 角色
  '炮姐': { tags: ['misaka_mikoto'], rating: 'questionable', scoreThreshold: 20, strategy: 'tag_search' },
  '初音': { tags: ['hatsune_miku'], rating: 'questionable', scoreThreshold: 50, strategy: 'tag_search' },
  '初音未来': { tags: ['hatsune_miku'], rating: 'questionable', scoreThreshold: 50, strategy: 'tag_search' },
  '雷姆': { tags: ['rem_(re:zero)'], rating: 'questionable', scoreThreshold: 30, strategy: 'tag_search' },
  '英梨梨': { tags: ['sawamura_spencer_eriri'], rating: 'questionable', scoreThreshold: 20, strategy: 'tag_search' },
  // 泛化请求
  '涩图': { tags: [], rating: 'explicit', scoreThreshold: 100, strategy: 'random_high_score' },
  '色图': { tags: [], rating: 'explicit', scoreThreshold: 100, strategy: 'random_high_score' },
  '来个色色的图': { tags: [], rating: 'explicit', scoreThreshold: 100, strategy: 'random_high_score' },
}

export function initTags(ctx: Context) {
  ;(ctx.model as any).extend(TABLE, {
    id: 'unsigned',
    name: 'string',
    valid: 'unsigned',
    count: 'unsigned',
    updatedAt: 'timestamp',
  }, {
    primary: 'id',
    autoInc: true,
    unique: ['name'],
  })
}

/** 查询 yande.re tag API */
async function queryTagAPI(
  ctx: Context,
  config: Config,
  name: string,
  logger: Logger,
  limit = 10,
): Promise<Array<{ name: string; count: number }>> {
  let url = `https://yande.re/tag.json?name=${encodeURIComponent(name)}&limit=${limit}&order=count`
  const options: Record<string, any> = { headers: {}, timeout: 10000 }
  if (config.dnsOverride) {
    const m = config.dnsOverride.match(/^(.+):(\d+):(.+)$/)
    if (m) {
      url = url.replace(`://${m[1]}`, `://${m[3]}:${m[2]}`)
      options.headers['Host'] = m[1]
    }
  }
  if (config.proxy) options.proxyAgent = config.proxy

  try {
    const res = await ctx.http.get<any>(url, options)
    const tags = Array.isArray(res) ? res : []
    logger.info('tag API 查询 %s 返回 %d 条', name, tags.length)
    return tags
  } catch (err: any) {
    logger.warn('tag API 查询 %s 失败: %s', name, err?.message)
    return []
  }
}

function pickAlternatives(tags: Array<{ name: string; count: number }>, exclude?: string): string[] {
  return tags
    .filter(t => t.count > 0 && t.name !== exclude)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(t => t.name)
}

/** 查询 yande.re tag API 验证标签，返回验证结果和近似替代 */
export async function validateTag(
  ctx: Context,
  config: Config,
  tag: string,
  logger: Logger,
): Promise<{ valid: boolean; alternatives: string[] }> {
  // 1. 查本地缓存（7天有效）
  const cached: any[] = await db(ctx).get(TABLE, { name: tag })
  if (cached.length > 0 && Date.now() - +new Date(cached[0].updatedAt) < 7 * 86400000) {
    return { valid: !!cached[0].valid, alternatives: [] }
  }

  // 2. 精确搜索
  const exactResults = await queryTagAPI(ctx, config, tag, logger)
  const exact = exactResults.find(t => t.name === tag)
  if (exact) {
    await upsert(ctx, tag, true, exact.count)
    return { valid: true, alternatives: [] }
  }

  // 精确搜索有结果但不完全匹配，返回这些作为替代
  if (exactResults.length > 0) {
    await upsert(ctx, tag, false, 0)
    return { valid: false, alternatives: pickAlternatives(exactResults) }
  }

  // 3. 去掉 _(series) 后缀再搜，如 furina_(genshin_impact) → furina
  const baseName = tag.replace(/_\(.*?\)$/, '')
  if (baseName !== tag) {
    logger.info('标签 %s 精确搜索无结果，尝试搜索 %s', tag, baseName)
    const baseResults = await queryTagAPI(ctx, config, baseName, logger)
    if (baseResults.length > 0) {
      await upsert(ctx, tag, false, 0)
      return { valid: false, alternatives: pickAlternatives(baseResults) }
    }
  }

  // 4. 用第一个词再搜，如 white_thighhighs → white
  const firstWord = tag.split('_')[0]
  if (firstWord.length >= 3 && firstWord !== baseName) {
    logger.info('标签 %s 仍无结果，尝试搜索 %s', tag, firstWord)
    const wideResults = await queryTagAPI(ctx, config, firstWord, logger)
    if (wideResults.length > 0) {
      await upsert(ctx, tag, false, 0)
      return { valid: false, alternatives: pickAlternatives(wideResults) }
    }
  }

  await upsert(ctx, tag, false, 0)
  return { valid: false, alternatives: [] }
}

async function upsert(ctx: Context, name: string, valid: boolean, count: number) {
  const data = { name, valid: valid ? 1 : 0, count, updatedAt: new Date() }
  const existing: any[] = await db(ctx).get(TABLE, { name })
  if (existing.length > 0) {
    await db(ctx).set(TABLE, { name }, data)
  } else {
    await db(ctx).create(TABLE, data)
  }
}
