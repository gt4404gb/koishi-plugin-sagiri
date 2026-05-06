var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var src_exports = {};
__export(src_exports, {
  Config: () => Config,
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(src_exports);
var import_koishi2 = require("koishi");

// src/types.ts
var import_koishi = require("koishi");
var Config = import_koishi.Schema.object({
  model: import_koishi.Schema.string().description("ChatLuna \u6A21\u578B\u540D\u79F0\uFF08\u7559\u7A7A\u4F7F\u7528 ChatLuna \u9ED8\u8BA4\u6A21\u578B\uFF09"),
  proxy: import_koishi.Schema.string().description("\u4EE3\u7406\u5730\u5740\uFF0C\u5982 http://127.0.0.1:1087\uFF08\u7528\u4E8E\u8BBF\u95EE yande.re\uFF09"),
  dnsOverride: import_koishi.Schema.string().description("DNS \u8986\u76D6\uFF0C\u683C\u5F0F: yande.re:443:IP\u5730\u5740\uFF08\u4EE3\u7406\u7684\u5907\u9009\u65B9\u6848\uFF09"),
  defaultRating: import_koishi.Schema.union([
    import_koishi.Schema.const("safe").description("\u5168\u5E74\u9F84"),
    import_koishi.Schema.const("questionable").description("R15"),
    import_koishi.Schema.const("explicit").description("R18")
  ]).default("safe").description("\u9ED8\u8BA4\u8BC4\u7EA7"),
  minScore: import_koishi.Schema.number().default(50).min(0).max(500).description("\u6700\u4F4E\u8BC4\u5206\u9608\u503C"),
  minResolution: import_koishi.Schema.number().default(800).min(0).description("\u6700\u5C0F\u5BBD\u5EA6\uFF08\u50CF\u7D20\uFF09"),
  maxImages: import_koishi.Schema.number().default(3).min(1).max(10).description("\u6BCF\u6B21\u6700\u5927\u8FD4\u56DE\u56FE\u7247\u6570"),
  cacheExpiry: import_koishi.Schema.number().default(168).min(1).description("\u7F13\u5B58\u8FC7\u671F\u65F6\u95F4\uFF08\u5C0F\u65F6\uFF09"),
  enableCache: import_koishi.Schema.boolean().default(true).description("\u542F\u7528\u67E5\u8BE2\u7F13\u5B58")
});

// src/cache.ts
var TABLE = "sagiri_tag_cache";
var db = (ctx) => ctx.database;
function initCache(ctx) {
  ;
  ctx.model.extend(TABLE, {
    id: "unsigned",
    query: "string",
    tags: "text",
    rating: "string",
    scoreThreshold: "unsigned",
    strategy: "string",
    hitCount: "unsigned",
    createdAt: "timestamp",
    updatedAt: "timestamp"
  }, {
    primary: "id",
    autoInc: true,
    unique: ["query"]
  });
}
async function lookupCache(ctx, query, config, logger) {
  if (!config.enableCache) return null;
  const entries = await db(ctx).get(TABLE, { query });
  if (entries.length === 0) return null;
  const entry = entries[0];
  const expiryMs = config.cacheExpiry * 3600 * 1e3;
  if (Date.now() - +new Date(entry.updatedAt) > expiryMs) {
    await db(ctx).remove(TABLE, { id: entry.id });
    logger.info("\u7F13\u5B58\u8FC7\u671F\uFF0C\u5DF2\u79FB\u9664: %s", query);
    return null;
  }
  await db(ctx).set(TABLE, { id: entry.id }, {
    hitCount: entry.hitCount + 1,
    updatedAt: /* @__PURE__ */ new Date()
  });
  logger.info("\u7F13\u5B58\u547D\u4E2D: %s \u2192 %s (\u7B2C %d \u6B21)", query, entry.tags, entry.hitCount + 1);
  return {
    tags: JSON.parse(entry.tags),
    rating: entry.rating,
    scoreThreshold: entry.scoreThreshold,
    strategy: entry.strategy
  };
}
async function saveCache(ctx, query, result) {
  const data = {
    query,
    tags: JSON.stringify(result.tags),
    rating: result.rating,
    scoreThreshold: result.scoreThreshold,
    strategy: result.strategy,
    hitCount: 0,
    createdAt: /* @__PURE__ */ new Date(),
    updatedAt: /* @__PURE__ */ new Date()
  };
  const existing = await db(ctx).get(TABLE, { query });
  if (existing.length > 0) {
    await db(ctx).set(TABLE, { query }, {
      tags: data.tags,
      rating: data.rating,
      scoreThreshold: data.scoreThreshold,
      strategy: data.strategy,
      updatedAt: /* @__PURE__ */ new Date()
    });
  } else {
    await db(ctx).create(TABLE, data);
  }
}
async function clearCache(ctx) {
  const entries = await db(ctx).get(TABLE, {});
  await db(ctx).remove(TABLE, {});
  return entries.length;
}
async function getCacheStats(ctx) {
  const entries = await db(ctx).get(TABLE, {});
  const topHits = [...entries].sort((a, b) => b.hitCount - a.hitCount).slice(0, 10);
  return { total: entries.length, topHits };
}
function startCleanup(ctx, config, logger) {
  return ctx.setInterval(async () => {
    if (!config.enableCache) return;
    const expiryMs = config.cacheExpiry * 3600 * 1e3;
    const entries = await db(ctx).get(TABLE, {});
    let removed = 0;
    for (const entry of entries) {
      if (Date.now() - +new Date(entry.updatedAt) > expiryMs) {
        await db(ctx).remove(TABLE, { id: entry.id });
        removed++;
      }
    }
    if (removed > 0) {
      logger.info("\u6E05\u7406\u8FC7\u671F\u7F13\u5B58 %d \u6761", removed);
    }
  }, 3600 * 1e3);
}

// src/tags.ts
var TABLE2 = "sagiri_tag_validate";
var db2 = (ctx) => ctx.database;
var ALIASES = {
  // 服饰/穿着（yande.re 没有 black_thighhighs/white_thighhighs，只有 thighhighs）
  "\u9ED1\u4E1D": { tags: ["thighhighs"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u767D\u4E1D": { tags: ["thighhighs"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u8FC7\u819D\u889C": { tags: ["thighhighs"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u8FDE\u88E4\u889C": { tags: ["pantyhose"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u9ED1\u8FDE\u88E4\u889C": { tags: ["pantyhose"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u5DE8\u4E73": { tags: ["large_breasts"], rating: "questionable", scoreThreshold: 50, strategy: "tag_search" },
  "\u5E73\u80F8": { tags: ["flat_chest"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u841D\u8389": { tags: ["loli"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u5973\u4EC6": { tags: ["maid"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u6CF3\u88C5": { tags: ["swimsuit"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u6BD4\u57FA\u5C3C": { tags: ["bikini"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u773C\u955C": { tags: ["glasses"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u548C\u670D": { tags: ["kimono"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u5154\u5973\u90CE": { tags: ["bunny_suit"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u6C34\u624B\u670D": { tags: ["sailor_dress"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u5236\u670D": { tags: ["uniform"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u62A4\u58EB": { tags: ["nurse"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u5A5A\u7EB1": { tags: ["wedding_dress"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u54E5\u7279\u841D\u8389": { tags: ["gothic_lolita"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  // 属性/发型
  "\u94F6\u53D1": { tags: ["silver_hair"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u91D1\u53D1": { tags: ["blonde_hair"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u53CC\u9A6C\u5C3E": { tags: ["twintails"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u5355\u9A6C\u5C3E": { tags: ["ponytail"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u732B\u8033": { tags: ["cat_ears"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u517D\u8033": { tags: ["animal_ears"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u5929\u4F7F": { tags: ["angel"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  // 角色
  "\u70AE\u59D0": { tags: ["misaka_mikoto"], rating: "questionable", scoreThreshold: 20, strategy: "tag_search" },
  "\u521D\u97F3": { tags: ["hatsune_miku"], rating: "questionable", scoreThreshold: 50, strategy: "tag_search" },
  "\u521D\u97F3\u672A\u6765": { tags: ["hatsune_miku"], rating: "questionable", scoreThreshold: 50, strategy: "tag_search" },
  "\u96F7\u59C6": { tags: ["rem_(re:zero)"], rating: "questionable", scoreThreshold: 30, strategy: "tag_search" },
  "\u82F1\u68A8\u68A8": { tags: ["sawamura_spencer_eriri"], rating: "questionable", scoreThreshold: 20, strategy: "tag_search" },
  // 泛化请求
  "\u6DA9\u56FE": { tags: [], rating: "explicit", scoreThreshold: 100, strategy: "random_high_score" },
  "\u8272\u56FE": { tags: [], rating: "explicit", scoreThreshold: 100, strategy: "random_high_score" },
  "\u6765\u4E2A\u8272\u8272\u7684\u56FE": { tags: [], rating: "explicit", scoreThreshold: 100, strategy: "random_high_score" }
};
function initTags(ctx) {
  ;
  ctx.model.extend(TABLE2, {
    id: "unsigned",
    name: "string",
    valid: "unsigned",
    count: "unsigned",
    updatedAt: "timestamp"
  }, {
    primary: "id",
    autoInc: true,
    unique: ["name"]
  });
}
async function queryTagAPI(ctx, config, name2, logger, limit = 10) {
  let url = `https://yande.re/tag.json?name=${encodeURIComponent(name2)}&limit=${limit}&order=count`;
  const options = { headers: {}, timeout: 1e4 };
  if (config.dnsOverride) {
    const m = config.dnsOverride.match(/^(.+):(\d+):(.+)$/);
    if (m) {
      url = url.replace(`://${m[1]}`, `://${m[3]}:${m[2]}`);
      options.headers["Host"] = m[1];
    }
  }
  if (config.proxy) options.proxyAgent = config.proxy;
  try {
    const res = await ctx.http.get(url, options);
    const tags = Array.isArray(res) ? res : [];
    logger.info("tag API \u67E5\u8BE2 %s \u8FD4\u56DE %d \u6761", name2, tags.length);
    return tags;
  } catch (err) {
    logger.warn("tag API \u67E5\u8BE2 %s \u5931\u8D25: %s", name2, err?.message);
    return [];
  }
}
function pickAlternatives(tags, exclude) {
  return tags.filter((t) => t.count > 0 && t.name !== exclude).sort((a, b) => b.count - a.count).slice(0, 5).map((t) => t.name);
}
async function validateTag(ctx, config, tag, logger) {
  const cached = await db2(ctx).get(TABLE2, { name: tag });
  if (cached.length > 0 && Date.now() - +new Date(cached[0].updatedAt) < 7 * 864e5) {
    return { valid: !!cached[0].valid, alternatives: [] };
  }
  const exactResults = await queryTagAPI(ctx, config, tag, logger);
  const exact = exactResults.find((t) => t.name === tag);
  if (exact) {
    await upsert(ctx, tag, true, exact.count);
    return { valid: true, alternatives: [] };
  }
  if (exactResults.length > 0) {
    await upsert(ctx, tag, false, 0);
    return { valid: false, alternatives: pickAlternatives(exactResults) };
  }
  const baseName = tag.replace(/_\(.*?\)$/, "");
  if (baseName !== tag) {
    logger.info("\u6807\u7B7E %s \u7CBE\u786E\u641C\u7D22\u65E0\u7ED3\u679C\uFF0C\u5C1D\u8BD5\u641C\u7D22 %s", tag, baseName);
    const baseResults = await queryTagAPI(ctx, config, baseName, logger);
    if (baseResults.length > 0) {
      await upsert(ctx, tag, false, 0);
      return { valid: false, alternatives: pickAlternatives(baseResults) };
    }
  }
  const firstWord = tag.split("_")[0];
  if (firstWord.length >= 3 && firstWord !== baseName) {
    logger.info("\u6807\u7B7E %s \u4ECD\u65E0\u7ED3\u679C\uFF0C\u5C1D\u8BD5\u641C\u7D22 %s", tag, firstWord);
    const wideResults = await queryTagAPI(ctx, config, firstWord, logger);
    if (wideResults.length > 0) {
      await upsert(ctx, tag, false, 0);
      return { valid: false, alternatives: pickAlternatives(wideResults) };
    }
  }
  await upsert(ctx, tag, false, 0);
  return { valid: false, alternatives: [] };
}
async function upsert(ctx, name2, valid, count) {
  const data = { name: name2, valid: valid ? 1 : 0, count, updatedAt: /* @__PURE__ */ new Date() };
  const existing = await db2(ctx).get(TABLE2, { name: name2 });
  if (existing.length > 0) {
    await db2(ctx).set(TABLE2, { name: name2 }, data);
  } else {
    await db2(ctx).create(TABLE2, data);
  }
}

// src/llm.ts
var SYSTEM_PROMPT = `\u4F60\u662F yande.re \u56FE\u7AD9\u7684\u6807\u7B7E\u5339\u914D\u52A9\u624B\u3002\u5C06\u7528\u6237\u7684\u4E2D\u6587\u81EA\u7136\u8BED\u8A00\u67E5\u8BE2\u8F6C\u6362\u4E3A yande.re \u641C\u7D22\u6807\u7B7E\u3002

## \u6838\u5FC3\u89C4\u5219
- \u4F60\u5FC5\u987B\u8FD4\u56DE yande.re \u4E0A\u771F\u5B9E\u5B58\u5728\u7684\u6807\u7B7E\uFF0C\u4E0D\u80FD\u7F16\u9020\u6807\u7B7E
- tags \u6700\u591A 1-2 \u4E2A\u3002yande.re \u591A\u6807\u7B7E\u662F AND \u5173\u7CFB\uFF0C\u6807\u7B7E\u8D8A\u591A\u7ED3\u679C\u8D8A\u5C11
- \u6CDB\u5316\u8BF7\u6C42\uFF08"\u6765\u4E2A\u8272\u8272\u7684\u56FE"\uFF09\u7528 strategy "random_high_score"\uFF0Ctags \u7559\u7A7A
- \u5177\u4F53\u89D2\u8272/\u670D\u9970/\u573A\u666F\u7528 strategy "tag_search"

## \u89D2\u8272\u6807\u7B7E\u547D\u540D\u89C4\u5219\uFF08\u91CD\u8981\uFF09
\u89D2\u8272\u6807\u7B7E\u683C\u5F0F\u662F\u300C\u89D2\u8272\u540D\u7684\u82F1\u6587\u5168\u540D\u300D\uFF0C\u7528\u4E0B\u5212\u7EBF\u8FDE\u63A5\uFF0C\u4E0D\u8981\u7528\u804C\u9636/\u79F0\u53F7/\u522B\u540D\uFF1A
- \u739B\u4FEE\u2192mash_kyrielight\uFF08\u4E0D\u662F shielder\uFF09
- saber\u2192saber_(fate)\uFF08\u5E26\u4F5C\u54C1\u524D\u7F00\u6D88\u6B67\u4E49\uFF09
- \u70AE\u59D0/\u5FA1\u5742\u7F8E\u7434\u2192misaka_mikoto
- \u82F1\u68A8\u68A8\u2192sawamura_spencer_eriri
- \u96F7\u59C6\u2192rem_(re:zero)
- \u521D\u97F3\u672A\u6765\u2192hatsune_miku
- \u5982\u679C\u4E0D\u786E\u5B9A\u89D2\u8272\u5168\u540D\uFF0C\u7528\u89D2\u8272\u7684\u65E5\u6587\u7F57\u9A6C\u97F3\u5168\u540D

## \u5E38\u89C1\u4E2D\u6587\u2192yande.re \u6807\u7B7E\u6620\u5C04\uFF08\u5FC5\u987B\u4F7F\u7528\u8FD9\u4E9B\u771F\u5B9E\u6807\u7B7E\uFF09
\u670D\u9970/\u7A7F\u7740\uFF1A
  \u9ED1\u4E1D/\u767D\u4E1D/\u8FC7\u819D\u889C\u2192thighhighs\uFF08yande.re \u6CA1\u6709\u989C\u8272\u53D8\u4F53\u5982 black_thighhighs\uFF0C\u7EDF\u4E00\u7528 thighhighs\uFF09
  \u8FDE\u88E4\u889C/\u88E4\u889C\u2192pantyhose | \u9ED1\u8272\u8FDE\u88E4\u889C\u2192pantyhose
  \u5DE8\u4E73\u2192large_breasts | \u5E73\u80F8\u2192flat_chest | \u841D\u8389\u2192loli
  \u5973\u4EC6\u2192maid | \u5236\u670D\u2192uniform | \u6C34\u624B\u670D\u2192sailor_dress
  \u6CF3\u88C5\u2192swimsuit | \u6BD4\u57FA\u5C3C\u2192bikini | \u5154\u5973\u90CE\u2192bunny_suit
  \u773C\u955C\u2192glasses | \u5A5A\u7EB1/\u5AC1\u8863\u2192wedding_dress | \u548C\u670D\u2192kimono
  \u54E5\u7279\u841D\u8389\u2192gothic_lolita | \u62A4\u58EB\u2192nurse | \u5973\u5B50\u6CF3\u88C5\u2192school_swimsuit

\u5C5E\u6027/\u6982\u5FF5\uFF1A
  \u94F6\u53D1\u2192silver_hair | \u91D1\u53D1\u2192blonde_hair | \u53CC\u9A6C\u5C3E\u2192twintails
  \u5355\u9A6C\u5C3E\u2192ponytail | \u517D\u8033\u2192animal_ears | \u732B\u8033\u2192cat_ears
  \u50B2\u5A07\u2192tsundere | \u5929\u4F7F\u2192angel

## \u8F93\u51FA\u683C\u5F0F
\u53EA\u8FD4\u56DE\u5408\u6CD5 JSON\uFF0C\u4E0D\u8981 markdown \u4EE3\u7801\u5757\uFF0C\u4E0D\u8981\u89E3\u91CA\uFF1A
{"tags":["..."],"rating":"explicit","score_threshold":50,"strategy":"tag_search"}

rating: \u660E\u786ER18\u7528"explicit"\uFF0C\u6A21\u7CCA\u7528"questionable"\uFF0C\u65E0\u6697\u793A\u7528"safe"
score_threshold: \u51B7\u95E8\u89D2\u8272\u964D\u523010\uFF0C\u70ED\u95E8\u4FDD\u630150+`;
var MAX_LLM_RETRIES = 2;
async function callLLM(model, messages) {
  const response = await model.invoke(messages);
  const content = typeof response?.content === "string" ? response.content : Array.isArray(response?.content) ? response.content.find((c) => c.type === "text")?.text || JSON.stringify(response.content) : null;
  if (!content) throw new Error("LLM \u8FD4\u56DE\u5185\u5BB9\u4E3A\u7A7A");
  return content;
}
function parseLLMResponse(content, query, config) {
  let parsed;
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("\u672A\u627E\u5230 JSON");
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    return {
      tags: [query.replace(/\s+/g, "_").toLowerCase()],
      rating: config.defaultRating,
      scoreThreshold: config.minScore,
      strategy: "tag_search"
    };
  }
  return {
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    rating: parsed.rating || config.defaultRating,
    scoreThreshold: parsed.score_threshold || config.minScore,
    strategy: parsed.strategy === "random_high_score" ? "random_high_score" : "tag_search"
  };
}
async function matchTags(ctx, config, query, logger) {
  const cached = await lookupCache(ctx, query, config, logger);
  if (cached) return cached;
  const alias = ALIASES[query];
  if (alias) {
    logger.info("\u547D\u4E2D\u9884\u8BBE\u6620\u5C04: %s \u2192 %s", query, alias.tags.join(", "));
    await saveCache(ctx, query, alias);
    return alias;
  }
  const modelName = config.model || ctx.chatluna?.config?.defaultModel;
  if (!modelName) {
    throw new Error("\u672A\u914D\u7F6E ChatLuna \u6A21\u578B\uFF0C\u8BF7\u5728\u63D2\u4EF6\u8BBE\u7F6E\u4E2D\u6307\u5B9A\u6A21\u578B\u540D\u79F0");
  }
  logger.info("\u8C03\u7528 ChatLuna \u6A21\u578B: %s, \u67E5\u8BE2: %s", modelName, query);
  let modelRef;
  try {
    modelRef = await ctx.chatluna.createChatModel(modelName);
  } catch (err) {
    throw new Error(`ChatLuna \u6A21\u578B\u521B\u5EFA\u5931\u8D25: ${err?.message || err}`);
  }
  const model = modelRef?.value || modelRef;
  if (!model?.invoke) {
    throw new Error("ChatLuna \u6A21\u578B\u5B9E\u4F8B\u65E0\u6548");
  }
  const { HumanMessage, SystemMessage } = await import("@langchain/core/messages");
  let messages = [new SystemMessage(SYSTEM_PROMPT), new HumanMessage(query)];
  let result = null;
  for (let attempt = 0; attempt <= MAX_LLM_RETRIES; attempt++) {
    let content;
    try {
      content = await callLLM(model, messages);
    } catch (err) {
      throw new Error(`LLM \u8C03\u7528\u5931\u8D25: ${err?.message || err}`);
    }
    logger.info("LLM \u539F\u59CB\u8FD4\u56DE (\u7B2C %d \u6B21): %s", attempt + 1, content);
    result = parseLLMResponse(content, query, config);
    const invalidTags = [];
    const allAlternatives = [];
    const replacements = {};
    for (const tag of result.tags) {
      const v = await validateTag(ctx, config, tag, logger);
      if (!v.valid) {
        if (v.alternatives.length > 0) {
          replacements[tag] = v.alternatives[0];
          allAlternatives.push(...v.alternatives);
          logger.info("\u6807\u7B7E %s \u4E0D\u5B58\u5728\uFF0C\u66FF\u6362\u4E3A %s (\u5019\u9009: %s)", tag, v.alternatives[0], v.alternatives.join(", "));
        } else {
          invalidTags.push(tag);
          logger.warn("\u6807\u7B7E %s \u4E0D\u5B58\u5728\u4E14\u65E0\u66FF\u4EE3", tag);
        }
      }
    }
    result.tags = result.tags.map((t) => replacements[t] || t);
    const failedTags = [...invalidTags, ...Object.keys(replacements)];
    if (failedTags.length > 0 && attempt < MAX_LLM_RETRIES) {
      let feedback = `\u4F60\u8FD4\u56DE\u7684\u6807\u7B7E ${JSON.stringify(failedTags)} \u5728 yande.re \u4E0A\u4E0D\u5B58\u5728\u6216\u5DF2\u88AB\u66FF\u6362\u3002`;
      if (allAlternatives.length > 0) {
        const unique = [...new Set(allAlternatives)];
        feedback += ` yande.re \u4E0A\u5B58\u5728\u7684\u76F8\u4F3C\u6807\u7B7E\u6709: ${unique.join(", ")}\u3002\u8BF7\u4F18\u5148\u4ECE\u4E2D\u9009\u62E9\u3002`;
      }
      feedback += " \u8BB0\u4F4F\uFF1A\u89D2\u8272\u7528\u82F1\u6587\u5168\u540D\u4E0D\u8981\u52A0\u62EC\u53F7\u540E\u7F00\uFF08\u5982 furina \u4E0D\u662F furina_(genshin_impact)\uFF09\u3002";
      logger.info("\u53CD\u9988 LLM \u91CD\u8BD5: %s", feedback);
      messages = [
        new SystemMessage(SYSTEM_PROMPT),
        new HumanMessage(query),
        new HumanMessage(content),
        new HumanMessage(feedback)
      ];
      continue;
    }
    break;
  }
  await saveCache(ctx, query, result);
  return result;
}

// src/yandere.ts
var RATING_MAP = {
  safe: "rating:s",
  questionable: "rating:q",
  explicit: "rating:e"
};
var MAX_RETRIES = 2;
async function doSearch(ctx, config, tagParts, limit, page, logger) {
  const tagStr = tagParts.map((t) => encodeURIComponent(t)).join("+");
  let url = `https://yande.re/post.json?limit=${limit}&page=${page}&tags=${tagStr}`;
  const options = {
    headers: {},
    timeout: 15e3
  };
  if (config.dnsOverride) {
    const match = config.dnsOverride.match(/^(.+):(\d+):(.+)$/);
    if (match) {
      const [, host, port, ip] = match;
      url = url.replace(`://${host}`, `://${ip}:${port}`);
      options.headers["Host"] = host;
    }
  }
  if (config.proxy) {
    options.proxyAgent = config.proxy;
  }
  logger.info("\u8BF7\u6C42 yande.re: tags=%s page=%d", tagStr, page);
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await ctx.http.get(url, options);
      const posts = Array.isArray(res) ? res : Array.isArray(res?.posts) ? res.posts : [];
      if (posts.length === 0) {
        logger.warn("yande.re \u65E0\u7ED3\u679C");
      } else {
        logger.info("yande.re \u8FD4\u56DE %d \u5F20\u56FE", posts.length);
      }
      return posts;
    } catch (err) {
      lastErr = err;
      if (err?.response?.status === 421) {
        logger.warn("yande.re \u9650\u6D41 (421)");
        throw new Error("yande.re \u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5");
      }
      if (attempt < MAX_RETRIES) {
        logger.warn("yande.re \u7B2C %d \u6B21\u8BF7\u6C42\u5931\u8D25\uFF0C\u91CD\u8BD5\u4E2D: %s", attempt + 1, err?.message);
        await new Promise((r) => setTimeout(r, 1e3));
      }
    }
  }
  logger.error("yande.re %d \u6B21\u8BF7\u6C42\u5747\u5931\u8D25: %s", MAX_RETRIES + 1, lastErr?.message || lastErr);
  throw new Error(`\u56FE\u7247\u6E90\u8BF7\u6C42\u5931\u8D25: ${lastErr?.message || "\u672A\u77E5\u9519\u8BEF"}`);
}
async function searchYandere(ctx, config, tags, rating, scoreThreshold, limit, logger) {
  const fullTags = [...tags, `score:>=${scoreThreshold}`];
  if (rating && RATING_MAP[rating]) fullTags.push(RATING_MAP[rating]);
  const firstPage = await doSearch(ctx, config, fullTags, limit, 1, logger);
  if (firstPage.length === 0) {
    if (tags.length === 0) return firstPage;
    logger.info("\u7ED3\u679C\u4E3A\u7A7A\uFF0C\u56DE\u9000\u5230\u5355\u6807\u7B7E\u641C\u7D22: %s", tags[0]);
    const fallbackTags = [tags[0], "score:>=20"];
    const fbFirst = await doSearch(ctx, config, fallbackTags, limit, 1, logger);
    if (fbFirst.length === 0) return fbFirst;
    if (fbFirst.length === limit) {
      const maxPage = Math.min(10, Math.ceil(fbFirst.length * 3 / limit));
      const rp = Math.floor(Math.random() * maxPage) + 1;
      if (rp > 1) {
        const rpResults = await doSearch(ctx, config, fallbackTags, limit, rp, logger);
        if (rpResults.length > 0) return rpResults;
      }
    }
    return fbFirst;
  }
  if (firstPage.length < limit) return firstPage;
  const randomPage = Math.floor(Math.random() * 10) + 1;
  if (randomPage === 1) return firstPage;
  const randomResults = await doSearch(ctx, config, fullTags, limit, randomPage, logger);
  return randomResults.length > 0 ? randomResults : firstPage;
}

// src/utils.ts
function selectImages(posts, config, count) {
  const filtered = posts.filter(
    (p) => p.width >= config.minResolution && (p.sample_url || p.file_url)
  );
  const shuffled = [...filtered];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.min(count, config.maxImages));
}
function getImageUrl(post) {
  return post.sample_url || post.file_url || post.preview_url;
}

// src/index.ts
var name = "sagiri";
var inject = ["chatluna", "database"];
function apply(ctx, config) {
  const logger = ctx.logger("sagiri");
  initCache(ctx);
  initTags(ctx);
  const dispose = startCleanup(ctx, config, logger);
  ctx.on("dispose", () => {
    dispose();
  });
  ctx.command("sagiri <query:text>", "\u8BED\u4E49\u641C\u56FE").alias("\u641C\u56FE").option("r18", "-r \u5F3A\u5236 R18 \u6A21\u5F0F").option("safe", "-s \u5F3A\u5236\u5B89\u5168\u6A21\u5F0F").option("count", "-n <count:posint> \u56FE\u7247\u6570\u91CF", { fallback: config.maxImages }).usage("\u8F93\u5165\u4E2D\u6587\u63CF\u8FF0\u5373\u53EF\u641C\u7D22\uFF0C\u4F8B\u5982: /sagiri \u70AE\u59D0\u3001/sagiri \u9ED1\u4E1D -r\u3001/sagiri \u6765\u4E2A\u8272\u8272\u7684\u56FE").action(async ({ session, options }, query) => {
    if (!query?.trim()) return "\u8BF7\u8F93\u5165\u641C\u7D22\u63CF\u8FF0\uFF0C\u4F8B\u5982: /sagiri \u70AE\u59D0";
    query = query.trim();
    try {
      const msgIds = await session.send("\u{1F50D} \u641C\u7D22\u4E2D...");
      const match = await matchTags(ctx, config, query, logger);
      if (options?.r18) match.rating = "explicit";
      else if (options?.safe) match.rating = "safe";
      const searchTags = match.strategy === "random_high_score" ? [] : match.tags;
      const posts = await searchYandere(
        ctx,
        config,
        searchTags,
        match.rating,
        match.scoreThreshold,
        100,
        logger
      );
      const count = options?.count || config.maxImages;
      const selected = selectImages(posts, config, count);
      if (selected.length === 0) {
        if (msgIds?.[0]) session.bot.deleteMessage(session.channelId, msgIds[0]);
        return "\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u56FE\u7247\uFF0C\u6362\u4E2A\u63CF\u8FF0\u8BD5\u8BD5\uFF1F";
      }
      for (const post of selected) {
        const url = getImageUrl(post);
        try {
          const imgOpts = { timeout: 2e4, responseType: "arraybuffer" };
          if (config.proxy) imgOpts.proxyAgent = config.proxy;
          const buffer = await ctx.http.get(url, imgOpts);
          await session.send(import_koishi2.h.image(Buffer.from(buffer), "image/jpeg"));
        } catch (imgErr) {
          logger.warn("\u56FE\u7247\u4E0B\u8F7D\u5931\u8D25 %s: %s", url, imgErr?.message);
          try {
            await session.send(import_koishi2.h.image(url));
          } catch {
          }
        }
      }
      if (msgIds?.[0]) session.bot.deleteMessage(session.channelId, msgIds[0]);
    } catch (err) {
      logger.error("\u641C\u7D22\u5931\u8D25: %s", err?.message || err);
      return `\u641C\u7D22\u5931\u8D25: ${err?.message || "\u672A\u77E5\u9519\u8BEF"}`;
    }
  });
  ctx.command("sagiri.r18 <query:text>", "R18 \u8BED\u4E49\u641C\u56FE").action(async ({ session }, query) => {
    if (!query?.trim()) return "\u8BF7\u8F93\u5165\u641C\u7D22\u63CF\u8FF0";
    return session.execute(`sagiri ${query.trim()} -r`);
  });
  ctx.command("sagiri.safe <query:text>", "\u5B89\u5168\u6A21\u5F0F\u641C\u56FE").action(async ({ session }, query) => {
    if (!query?.trim()) return "\u8BF7\u8F93\u5165\u641C\u7D22\u63CF\u8FF0";
    return session.execute(`sagiri ${query.trim()} -s`);
  });
  ctx.command("sagiri.cache.clear", "\u6E05\u9664\u641C\u56FE\u7F13\u5B58").action(async () => {
    const count = await clearCache(ctx);
    return `\u5DF2\u6E05\u9664 ${count} \u6761\u7F13\u5B58`;
  });
  ctx.command("sagiri.cache.stats", "\u67E5\u770B\u7F13\u5B58\u7EDF\u8BA1").action(async () => {
    const stats = await getCacheStats(ctx);
    const lines = [`\u7F13\u5B58\u603B\u6570: ${stats.total} \u6761`];
    if (stats.topHits.length > 0) {
      lines.push("\n\u70ED\u95E8\u67E5\u8BE2:");
      stats.topHits.forEach((entry, i) => {
        lines.push(`  ${i + 1}. "${entry.query}" \u2192 ${entry.tags} (${entry.hitCount} \u6B21)`);
      });
    }
    return lines.join("\n");
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Config,
  apply,
  inject,
  name
});
//# sourceMappingURL=index.js.map
