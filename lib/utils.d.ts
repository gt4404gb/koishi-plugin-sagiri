import { Config, YanderePost } from './types';
/** 从搜索结果中筛选高质量图片并随机选取 */
export declare function selectImages(posts: YanderePost[], config: Config, count: number): YanderePost[];
/** 格式化来源信息 */
export declare function formatSourceInfo(posts: YanderePost[]): string;
/** 获取最佳图片 URL（优先 sample，适合 QQ 传输） */
export declare function getImageUrl(post: YanderePost): string;
