import { Context, Logger } from 'koishi';
import { Config, TagCacheEntry, TagMatchResult } from './types';
export declare function initCache(ctx: Context): void;
export declare function lookupCache(ctx: Context, query: string, config: Config, logger: Logger): Promise<TagMatchResult | null>;
export declare function saveCache(ctx: Context, query: string, result: TagMatchResult): Promise<void>;
export declare function clearCache(ctx: Context): Promise<number>;
export declare function getCacheStats(ctx: Context): Promise<{
    total: number;
    topHits: TagCacheEntry[];
}>;
export declare function startCleanup(ctx: Context, config: Config, logger: Logger): () => void;
