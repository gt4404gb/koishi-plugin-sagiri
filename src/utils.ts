import { Config, YanderePost } from './types'

/** 从搜索结果中筛选高质量图片并随机选取 */
export function selectImages(
  posts: YanderePost[],
  config: Config,
  count: number,
): YanderePost[] {
  const filtered = posts.filter(p =>
    p.width >= config.minResolution &&
    (p.sample_url || p.file_url),
  )

  // 随机打乱并取前 N 张
  const shuffled = [...filtered]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }

  return shuffled.slice(0, Math.min(count, config.maxImages))
}

/** 格式化来源信息 */
export function formatSourceInfo(posts: YanderePost[]): string {
  return posts.map((p, i) =>
    `[${i + 1}] score:${p.score} ${p.width}x${p.height} https://yande.re/post/show/${p.id}`,
  ).join('\n')
}

/** 获取最佳图片 URL（优先 sample，适合 QQ 传输） */
export function getImageUrl(post: YanderePost): string {
  return post.sample_url || post.file_url || post.preview_url
}
