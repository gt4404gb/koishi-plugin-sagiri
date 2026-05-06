import { Context, Logger } from 'koishi'
import { Config, YanderePost } from './types'

// yande.re rating 用单字母
const RATING_MAP: Record<string, string> = {
  safe: 'rating:s',
  questionable: 'rating:q',
  explicit: 'rating:e',
}

const MAX_RETRIES = 2

export async function searchYandere(
  ctx: Context,
  config: Config,
  tags: string[],
  rating: string,
  scoreThreshold: number,
  limit: number,
  logger: Logger,
): Promise<YanderePost[]> {
  const tagParts = [...tags, `score:>=${scoreThreshold}`]
  if (rating && RATING_MAP[rating]) {
    tagParts.push(RATING_MAP[rating])
  }

  const page = Math.floor(Math.random() * 5) + 1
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
