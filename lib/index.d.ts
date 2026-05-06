import { Context } from 'koishi';
import { Config as ConfigType } from './types';
export { Config } from './types';
export declare const name = "sagiri";
export declare const inject: string[];
export declare function apply(ctx: Context, config: ConfigType): void;
