import { Context, h } from 'koishi'
import { Config as ConfigType } from './types'
export { Config } from './types'
export const name = 'sagiri'
export const inject = ['chatluna', 'database']

import { initCache, startCleanup, clearCache, getCacheStats } from './cache'
import { initTags } from './tags'
import { matchTags } from './llm'
import { searchYandere } from './yandere'
import { selectImages, formatSourceInfo, getImageUrl } from './utils'

export function apply(ctx: Context, config: ConfigType) {
  const logger = ctx.logger('sagiri')

  // 初始化数据库缓存表
  initCache(ctx)
  initTags(ctx)
  const dispose = startCleanup(ctx, config, logger)

  ctx.on('dispose', () => {
    dispose()
  })

  // 主搜索命令
  ctx.command('sagiri <query:text>', '语义搜图')
    .alias('搜图')
    .option('r18', '-r 强制 R18 模式')
    .option('safe', '-s 强制安全模式')
    .option('count', '-n <count:posint> 图片数量', { fallback: config.maxImages })
    .usage('输入中文描述即可搜索，例如: /sagiri 炮姐、/sagiri 黑丝 -r、/sagiri 来个色色的图')
    .action(async ({ session, options }, query) => {
      if (!query?.trim()) return '请输入搜索描述，例如: /sagiri 炮姐'

      query = query.trim()

      try {
        const msgIds = await session.send('🔍 搜索中...')

        // 1. 语义匹配标签
        const match = await matchTags(ctx, config, query, logger)

        // 命令行选项覆盖评级
        if (options?.r18) match.rating = 'explicit'
        else if (options?.safe) match.rating = 'safe'

        // 2. 随机高分策略：不限定标签，只按评分搜索
        const searchTags = match.strategy === 'random_high_score' ? [] : match.tags

        // 3. 搜索 yande.re
        const posts = await searchYandere(
          ctx, config,
          searchTags,
          match.rating,
          match.scoreThreshold,
          100,
          logger,
        )

        // 4. 筛选图片
        const count = options?.count || config.maxImages
        const selected = selectImages(posts, config, count)

        if (selected.length === 0) {
          // 撤回搜索提示
          if (msgIds?.[0]) session.bot.deleteMessage(session.channelId, msgIds[0])
          return '没有找到匹配的图片，换个描述试试？'
        }

        // 5. 下载并发送图片（yande.re 图片域名在国内也被墙，需要通过代理下载）
        for (const post of selected) {
          const url = getImageUrl(post)
          try {
            const imgOpts: Record<string, any> = { timeout: 20000, responseType: 'arraybuffer' }
            if (config.proxy) imgOpts.proxyAgent = config.proxy
            const buffer = await ctx.http.get<ArrayBuffer>(url, imgOpts)
            await session.send(h.image(Buffer.from(buffer), 'image/jpeg'))
          } catch (imgErr: any) {
            logger.warn('图片下载失败 %s: %s', url, imgErr?.message)
            try {
              await session.send(h.image(url))
            } catch {
              // 忽略
            }
          }
        }

        // 6. 撤回搜索提示
        if (msgIds?.[0]) session.bot.deleteMessage(session.channelId, msgIds[0])
      } catch (err: any) {
        logger.error('搜索失败: %s', err?.message || err)
        return `搜索失败: ${err?.message || '未知错误'}`
      }
    })

  // R18 快捷命令
  ctx.command('sagiri.r18 <query:text>', 'R18 语义搜图')
    .action(async ({ session }, query) => {
      if (!query?.trim()) return '请输入搜索描述'
      return session.execute(`sagiri ${query.trim()} -r`)
    })

  // 安全模式快捷命令
  ctx.command('sagiri.safe <query:text>', '安全模式搜图')
    .action(async ({ session }, query) => {
      if (!query?.trim()) return '请输入搜索描述'
      return session.execute(`sagiri ${query.trim()} -s`)
    })

  // 缓存管理
  ctx.command('sagiri.cache.clear', '清除搜图缓存')
    .action(async () => {
      const count = await clearCache(ctx)
      return `已清除 ${count} 条缓存`
    })

  ctx.command('sagiri.cache.stats', '查看缓存统计')
    .action(async () => {
      const stats = await getCacheStats(ctx)
      const lines = [`缓存总数: ${stats.total} 条`]
      if (stats.topHits.length > 0) {
        lines.push('\n热门查询:')
        stats.topHits.forEach((entry, i) => {
          lines.push(`  ${i + 1}. "${entry.query}" → ${entry.tags} (${entry.hitCount} 次)`)
        })
      }
      return lines.join('\n')
    })
}
