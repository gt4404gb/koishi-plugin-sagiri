import { Context, Logger } from 'koishi';
import { Config, YanderePost } from './types';
export declare function searchYandere(ctx: Context, config: Config, tags: string[], rating: string, scoreThreshold: number, limit: number, logger: Logger): Promise<YanderePost[]>;
