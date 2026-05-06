import { Schema } from 'koishi';
export interface Config {
    model: string;
    proxy: string;
    dnsOverride: string;
    defaultRating: 'safe' | 'questionable' | 'explicit';
    minScore: number;
    minResolution: number;
    maxImages: number;
    cacheExpiry: number;
    enableCache: boolean;
}
export declare const Config: Schema<Config>;
/** LLM 返回的标签匹配结果 */
export interface TagMatchResult {
    tags: string[];
    rating: string;
    scoreThreshold: number;
    strategy: 'tag_search' | 'random_high_score';
}
/** yande.re API 返回的帖子 */
export interface YanderePost {
    id: number;
    tags: string;
    file_url: string;
    sample_url: string;
    preview_url: string;
    score: number;
    rating: string;
    width: number;
    height: number;
    file_size: number;
    file_ext: string;
}
/** 数据库缓存条目 */
export interface TagCacheEntry {
    id: number;
    query: string;
    tags: string;
    rating: string;
    scoreThreshold: number;
    strategy: string;
    hitCount: number;
    createdAt: Date;
    updatedAt: Date;
}
