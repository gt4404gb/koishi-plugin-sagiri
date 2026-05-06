import { Context, Logger } from 'koishi'
import { Config, TagCacheEntry, TagMatchResult } from './types'

const TABLE = 'sagiri_tag_cache' as const

// Koishi 动态注册的表不在类型系统中，用 any 绕过
const db = (ctx: Context) => (ctx.database as any)

export function initCache(ctx: Context) {
  ;(ctx.model as any).extend(TABLE, {
    id: 'unsigned',
    query: 'string',
    tags: 'text',
    rating: 'string',
    scoreThreshold: 'unsigned',
    strategy: 'string',
    hitCount: 'unsigned',
    createdAt: 'timestamp',
    updatedAt: 'timestamp',
  }, {
    primary: 'id',
    autoInc: true,
    unique: ['query'],
  })
}

export async function lookupCache(
  ctx: Context,
  query: string,
  config: Config,
  logger: Logger,
): Promise<TagMatchResult | null> {
  if (!config.enableCache) return null

  const entries: TagCacheEntry[] = await db(ctx).get(TABLE, { query })
  if (entries.length === 0) return null

  const entry = entries[0]
  const expiryMs = config.cacheExpiry * 3600 * 1000
  if (Date.now() - +new Date(entry.updatedAt) > expiryMs) {
    await db(ctx).remove(TABLE, { id: entry.id })
    logger.info('缓存过期，已移除: %s', query)
    return null
  }

  await db(ctx).set(TABLE, { id: entry.id }, {
    hitCount: entry.hitCount + 1,
    updatedAt: new Date(),
  })

  logger.info('缓存命中: %s → %s (第 %d 次)', query, entry.tags, entry.hitCount + 1)
  return {
    tags: JSON.parse(entry.tags),
    rating: entry.rating,
    scoreThreshold: entry.scoreThreshold,
    strategy: entry.strategy as TagMatchResult['strategy'],
  }
}

export async function saveCache(
  ctx: Context,
  query: string,
  result: TagMatchResult,
): Promise<void> {
  const data = {
    query,
    tags: JSON.stringify(result.tags),
    rating: result.rating,
    scoreThreshold: result.scoreThreshold,
    strategy: result.strategy,
    hitCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  const existing: TagCacheEntry[] = await db(ctx).get(TABLE, { query })
  if (existing.length > 0) {
    await db(ctx).set(TABLE, { query }, {
      tags: data.tags,
      rating: data.rating,
      scoreThreshold: data.scoreThreshold,
      strategy: data.strategy,
      updatedAt: new Date(),
    })
  } else {
    await db(ctx).create(TABLE, data)
  }
}

export async function clearCache(ctx: Context): Promise<number> {
  const entries: TagCacheEntry[] = await db(ctx).get(TABLE, {})
  await db(ctx).remove(TABLE, {})
  return entries.length
}

export async function getCacheStats(ctx: Context): Promise<{ total: number; topHits: TagCacheEntry[] }> {
  const entries: TagCacheEntry[] = await db(ctx).get(TABLE, {})
  const topHits = [...entries]
    .sort((a, b) => b.hitCount - a.hitCount)
    .slice(0, 10)
  return { total: entries.length, topHits }
}

export function startCleanup(ctx: Context, config: Config, logger: Logger) {
  return ctx.setInterval(async () => {
    if (!config.enableCache) return
    const expiryMs = config.cacheExpiry * 3600 * 1000
    const entries: TagCacheEntry[] = await db(ctx).get(TABLE, {})
    let removed = 0
    for (const entry of entries) {
      if (Date.now() - +new Date(entry.updatedAt) > expiryMs) {
        await db(ctx).remove(TABLE, { id: entry.id })
        removed++
      }
    }
    if (removed > 0) {
      logger.info('清理过期缓存 %d 条', removed)
    }
  }, 3600 * 1000)
}
