import { Context, Logger } from 'koishi';
import { Config, TagMatchResult } from './types';
/** 常用中文查询→标签精准映射，跳过 LLM 直接返回 */
export declare const ALIASES: Record<string, TagMatchResult>;
export declare function initTags(ctx: Context): void;
/** 查询 yande.re tag API 验证标签，返回验证结果和近似替代 */
export declare function validateTag(ctx: Context, config: Config, tag: string, logger: Logger): Promise<{
    valid: boolean;
    alternatives: string[];
}>;
