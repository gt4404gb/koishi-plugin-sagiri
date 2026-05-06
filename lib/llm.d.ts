import { Context, Logger } from 'koishi';
import { Config, TagMatchResult } from './types';
export declare function matchTags(ctx: Context, config: Config, query: string, logger: Logger): Promise<TagMatchResult>;
