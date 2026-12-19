import crypto from "node:crypto";
import type { Redis } from "./redis.ts";
import { config } from "./config.ts";

export interface Translation { text: string; from: string }
export interface Provider { translate(text: string, target: string): Promise<Translation> }

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`translation provider returned ${res.status}`);
  return res.json() as Promise<any>;
}

export function createProvider(): Provider | null {
  const { provider, key, url } = config.translate;
  if (provider === "libretranslate" && url) return {
    async translate(q, target) {
      const code = target === "zh" ? "zh-Hans" : target;
      const d = await post(`${url.replace(/\/$/, "")}/translate`, { q, source: "auto", target: code, format: "text", api_key: key || undefined });
      return { text: d.translatedText, from: (d.detectedLanguage?.language ?? "").split("-")[0] };
    },
  };
  if (provider === "google" && key) return {
    async translate(q, target) {
      const d = await post("https://translation.googleapis.com/language/translate/v2",
        { q, target: target === "zh" ? "zh-CN" : target, format: "text" }, { "x-goog-api-key": key });
      const t = d.data.translations[0];
      return { text: t.translatedText, from: (t.detectedSourceLanguage ?? "").split("-")[0] };
    },
  };
  if (provider === "deepl" && key) return {
    async translate(q, target) {
      const base = url.replace(/\/$/, "") || (key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com");
      const d = await post(`${base}/v2/translate`, { text: [q], target_lang: target.toUpperCase() }, { authorization: `DeepL-Auth-Key ${key}` });
      const t = d.translations[0];
      return { text: t.text, from: t.detected_source_language.toLowerCase() };
    },
  };
  return null;
}

export class Translator {
  private provider = createProvider();
  private redis: Redis;
  constructor(redis: Redis) { this.redis = redis; }
  get available() { return this.provider !== null; }

  async translate(text: string, target: string): Promise<Translation> {
    const key = "tr:" + crypto.createHash("sha256").update(`${config.translate.provider}|${target}|${text}`).digest("hex");
    const hit = await this.redis.cmd<string | null>("GET", key);
    if (hit) return JSON.parse(hit);
    const result = await this.provider!.translate(text, target);
    await this.redis.cmd("SET", key, JSON.stringify(result), "EX", 3600);
    return result;
  }
}
