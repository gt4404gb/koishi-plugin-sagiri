import { Context, Logger } from 'koishi'
import { Config, YanderePost } from './types'

// yande.re rating 用单字母
const RATING_MAP: Record<string, string> = {
  safe: 'rating:s',
  questionable: 'rating:q',
  explicit: 'rating:e',
}

const MAX_RETRIES = 2

async function doSearch(
  ctx: Context,
  config: Config,
  tagParts: string[],
  limit: number,
  page: number,
  logger: Logger,
): Promise<YanderePost[]> {
  const tagStr = tagParts.map(t => encodeURIComponent(t)).join('+')
  let url = `https://yande.re/post.json?limit=${limit}&page=${page}&tags=${tagStr}`

  const options: Record<string, any> = {
    headers: {},
    timeout: 15000,
  }

  if (config.dnsOverride) {
    const match = config.dnsOverride.match(/^(.+):(\d+):(.+)$/)
    if (match) {
      const [, host, port, ip] = match
      url = url.replace(`://${host}`, `://${ip}:${port}`)
      options.headers['Host'] = host
    }
  }

  if (config.proxy) {
    options.proxyAgent = config.proxy
  }

  logger.info('请求 yande.re: tags=%s page=%d', tagStr, page)

  let lastErr: any
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await ctx.http.get<any>(url, options)

      const posts: YanderePost[] = Array.isArray(res) ? res
        : Array.isArray(res?.posts) ? res.posts
        : []

      if (posts.length === 0) {
        logger.warn('yande.re 无结果')
      } else {
        logger.info('yande.re 返回 %d 张图', posts.length)
      }
      return posts
    } catch (err: any) {
      lastErr = err
      if (err?.response?.status === 421) {
        logger.warn('yande.re 限流 (421)')
        throw new Error('yande.re 请求过于频繁，请稍后再试')
      }
      if (attempt < MAX_RETRIES) {
        logger.warn('yande.re 第 %d 次请求失败，重试中: %s', attempt + 1, err?.message)
        await new Promise(r => setTimeout(r, 1000))
      }
    }
  }

  logger.error('yande.re %d 次请求均失败: %s', MAX_RETRIES + 1, lastErr?.message || lastErr)
  throw new Error(`图片源请求失败: ${lastErr?.message || '未知错误'}`)
}

export async function searchYandere(
  ctx: Context,
  config: Config,
  tags: string[],
  rating: string,
  scoreThreshold: number,
  limit: number,
  logger: Logger,
): Promise<YanderePost[]> {
  const fullTags = [...tags, `score:>=${scoreThreshold}`]
  if (rating && RATING_MAP[rating]) fullTags.push(RATING_MAP[rating])

  // 1. 先取第一页探测结果数量
  const firstPage = await doSearch(ctx, config, fullTags, limit, 1, logger)

  if (firstPage.length === 0) {
    // 无结果，尝试回退
    if (tags.length === 0) return firstPage

    logger.info('结果为空，回退到单标签搜索: %s', tags[0])
    const fallbackTags = [tags[0], 'score:>=20']

    // 回退也先取第一页探测
    const fbFirst = await doSearch(ctx, config, fallbackTags, limit, 1, logger)
    if (fbFirst.length === 0) return fbFirst

    // 回退结果也满了，随机翻页增加多样性
    if (fbFirst.length === limit) {
      const maxPage = Math.min(10, Math.ceil(fbFirst.length * 3 / limit))
      const rp = Math.floor(Math.random() * maxPage) + 1
      if (rp > 1) {
        const rpResults = await doSearch(ctx, config, fallbackTags, limit, rp, logger)
        if (rpResults.length > 0) return rpResults
      }
    }
    return fbFirst
  }

  // 2. 第一页不满（< 100），说明总结果就这些，直接用
  if (firstPage.length < limit) return firstPage

  // 3. 第一页满了（== 100），说明总结果 > 100，随机翻一页增加多样性
  //    保守取 1-10 页，如果随机页没结果就用第一页
  const randomPage = Math.floor(Math.random() * 10) + 1
  if (randomPage === 1) return firstPage

  const randomResults = await doSearch(ctx, config, fullTags, limit, randomPage, logger)
  return randomResults.length > 0 ? randomResults : firstPage
}
