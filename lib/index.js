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

// external/koishi-plugin-sagiri/src/index.ts
var src_exports = {};
__export(src_exports, {
  Config: () => Config,
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(src_exports);
var import_koishi2 = require("koishi");

// external/koishi-plugin-sagiri/src/types.ts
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

// external/koishi-plugin-sagiri/src/cache.ts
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

// external/koishi-plugin-sagiri/src/llm.ts
var SYSTEM_PROMPT = `\u4F60\u662F yande.re \u56FE\u7AD9\u7684\u6807\u7B7E\u5339\u914D\u52A9\u624B\u3002\u5C06\u7528\u6237\u7684\u4E2D\u6587\u81EA\u7136\u8BED\u8A00\u67E5\u8BE2\u8F6C\u6362\u4E3A yande.re \u641C\u7D22\u6807\u7B7E\u3002

\u89C4\u5219\uFF1A
1. \u89D2\u8272\u540D\u4F7F\u7528\u4E0B\u5212\u7EBF\u683C\u5F0F\uFF1A\u70AE\u59D0\u2192misaka_mikoto\uFF0C\u8335\u8482\u514B\u4E1D\u2192index\uFF0Csaber\u2192saber_(fate)
2. \u6982\u5FF5\u6620\u5C04\u5230\u591A\u4E2A\u76F8\u5173\u6807\u7B7E\uFF1A\u9ED1\u4E1D\u2192["thighhighs","black_legwear"]\uFF0C\u767D\u4E1D\u2192["white_thighhighs","white_legwear"]
3. \u6CDB\u5316\u8BF7\u6C42\uFF08\u5982"\u6765\u4E2A\u8272\u8272\u7684\u56FE"\u3001"\u6DA9\u56FE"\uFF09\u4F7F\u7528 strategy "random_high_score"\uFF0Ctags \u7559\u7A7A
4. \u5177\u4F53\u89D2\u8272/\u670D\u9970/\u573A\u666F\u8BF7\u6C42\u4F7F\u7528 strategy "tag_search"
5. rating \u6839\u636E\u67E5\u8BE2\u610F\u56FE\u5224\u65AD\uFF1A\u660E\u786E\u8981 R18 \u7528 "explicit"\uFF0C\u6A21\u7CCA\u7528 "questionable"\uFF0C\u65E0\u6697\u793A\u7528 "safe"
6. score_threshold \u6839\u636E\u6807\u7B7E\u70ED\u95E8\u7A0B\u5EA6\u8C03\u6574\uFF1A\u51B7\u95E8\u89D2\u8272\u53EF\u964D\u4F4E\u5230 10\uFF0C\u70ED\u95E8\u6982\u5FF5\u4FDD\u6301 50 \u4EE5\u4E0A

\u53EA\u8FD4\u56DE\u5408\u6CD5 JSON\uFF0C\u4E0D\u8981 markdown \u4EE3\u7801\u5757\uFF0C\u4E0D\u8981\u89E3\u91CA\uFF1A
{"tags":["..."],"rating":"explicit","score_threshold":50,"strategy":"tag_search"}`;
async function matchTags(ctx, config, query, logger) {
  const cached = await lookupCache(ctx, query, config, logger);
  if (cached) return cached;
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
  let response;
  try {
    response = await model.invoke([
      new SystemMessage(SYSTEM_PROMPT),
      new HumanMessage(query)
    ]);
  } catch (err) {
    throw new Error(`LLM \u8C03\u7528\u5931\u8D25: ${err?.message || err}`);
  }
  const content = typeof response?.content === "string" ? response.content : Array.isArray(response?.content) ? response.content.find((c) => c.type === "text")?.text || JSON.stringify(response.content) : null;
  if (!content) {
    throw new Error("LLM \u8FD4\u56DE\u5185\u5BB9\u4E3A\u7A7A");
  }
  logger.info("LLM \u539F\u59CB\u8FD4\u56DE: %s", content);
  let parsed;
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("\u672A\u627E\u5230 JSON");
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    logger.warn("LLM \u8FD4\u56DE\u975E JSON\uFF0C\u4F7F\u7528\u539F\u59CB\u67E5\u8BE2\u4F5C\u4E3A\u6807\u7B7E: %s", content);
    parsed = {
      tags: [query.replace(/\s+/g, "_").toLowerCase()],
      rating: config.defaultRating,
      score_threshold: config.minScore,
      strategy: "tag_search"
    };
  }
  const result = {
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    rating: parsed.rating || config.defaultRating,
    scoreThreshold: parsed.score_threshold || config.minScore,
    strategy: parsed.strategy === "random_high_score" ? "random_high_score" : "tag_search"
  };
  await saveCache(ctx, query, result);
  return result;
}

// external/koishi-plugin-sagiri/src/yandere.ts
var RATING_MAP = {
  safe: "rating:s",
  questionable: "rating:q",
  explicit: "rating:e"
};
var MAX_RETRIES = 2;
async function searchYandere(ctx, config, tags, rating, scoreThreshold, limit, logger) {
  const tagParts = [...tags, `score:>=${scoreThreshold}`];
  if (rating && RATING_MAP[rating]) {
    tagParts.push(RATING_MAP[rating]);
  }
  const page = Math.floor(Math.random() * 5) + 1;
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

// external/koishi-plugin-sagiri/src/utils.ts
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

// external/koishi-plugin-sagiri/src/index.ts
var name = "sagiri";
var inject = ["chatluna", "database"];
function apply(ctx, config) {
  const logger = ctx.logger("sagiri");
  initCache(ctx);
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
        40,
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
