import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { isDemo } from "./demo-mode";
import type { StorageMode } from "./types";

/**
 * Lớp lưu trữ khoá–giá trị tối giản.
 * - Có biến môi trường Upstash/Vercel KV  -> lưu trên Redis (dùng khi chạy online trên Vercel)
 * - Chạy trên máy (npm run dev / npm start) -> lưu file JSON trong thư mục .data/
 * - Trên Vercel mà chưa gắn Redis          -> lưu tạm ở /tmp (sẽ mất khi máy chủ khởi động lại)
 */
export interface KV {
  mode: StorageMode;
  hgetall(key: string): Promise<Record<string, string>>;
  hget(key: string, field: string): Promise<string | null>;
  hset(key: string, field: string, value: string): Promise<void>;
  hdel(key: string, field: string): Promise<void>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  incr(key: string): Promise<number>;
  del(key: string): Promise<void>;
}

class RedisKV implements KV {
  mode: StorageMode = "redis";
  constructor(private url: string, private token: string) {}

  private async cmd(...args: (string | number)[]): Promise<unknown> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!res.ok || data.error) {
      throw new Error(`Redis lỗi: ${data.error ?? res.status}`);
    }
    return data.result;
  }

  async hgetall(key: string) {
    const r = await this.cmd("HGETALL", key);
    const out: Record<string, string> = {};
    if (Array.isArray(r)) {
      for (let i = 0; i < r.length; i += 2) out[String(r[i])] = String(r[i + 1]);
    } else if (r && typeof r === "object") {
      for (const [k, v] of Object.entries(r)) out[k] = typeof v === "string" ? v : JSON.stringify(v);
    }
    return out;
  }
  async hget(key: string, field: string) {
    const r = await this.cmd("HGET", key, field);
    return r === null || r === undefined ? null : String(r);
  }
  async hset(key: string, field: string, value: string) {
    await this.cmd("HSET", key, field, value);
  }
  async hdel(key: string, field: string) {
    await this.cmd("HDEL", key, field);
  }
  async get(key: string) {
    const r = await this.cmd("GET", key);
    return r === null || r === undefined ? null : String(r);
  }
  async set(key: string, value: string) {
    await this.cmd("SET", key, value);
  }
  async incr(key: string) {
    return Number(await this.cmd("INCR", key));
  }
  async del(key: string) {
    await this.cmd("DEL", key);
  }
}

interface FileData {
  h: Record<string, Record<string, string>>;
  s: Record<string, string>;
}

class FileKV implements KV {
  private data: FileData | null = null;
  private loading: Promise<FileData> | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(private file: string, public mode: StorageMode) {}

  private async load(): Promise<FileData> {
    if (this.data) return this.data;
    if (!this.loading) {
      this.loading = (async () => {
        try {
          const raw = await fs.readFile(this.file, "utf8");
          const parsed = JSON.parse(raw) as Partial<FileData>;
          this.data = { h: parsed.h ?? {}, s: parsed.s ?? {} };
        } catch {
          this.data = { h: {}, s: {} };
        }
        return this.data;
      })();
    }
    return this.loading;
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(this.data);
    this.writing = this.writing.then(async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      const tmp = this.file + ".tmp";
      await fs.writeFile(tmp, snapshot, "utf8");
      await fs.rename(tmp, this.file);
    });
    return this.writing;
  }

  async hgetall(key: string) {
    const d = await this.load();
    return { ...(d.h[key] ?? {}) };
  }
  async hget(key: string, field: string) {
    const d = await this.load();
    return d.h[key]?.[field] ?? null;
  }
  async hset(key: string, field: string, value: string) {
    const d = await this.load();
    (d.h[key] ??= {})[field] = value;
    await this.persist();
  }
  async hdel(key: string, field: string) {
    const d = await this.load();
    if (d.h[key]) delete d.h[key][field];
    await this.persist();
  }
  async get(key: string) {
    const d = await this.load();
    return d.s[key] ?? null;
  }
  async set(key: string, value: string) {
    const d = await this.load();
    d.s[key] = value;
    await this.persist();
  }
  async incr(key: string) {
    const d = await this.load();
    const n = Number(d.s[key] ?? 0) + 1;
    d.s[key] = String(n);
    await this.persist();
    return n;
  }
  async del(key: string) {
    const d = await this.load();
    delete d.h[key];
    delete d.s[key];
    await this.persist();
  }
}

/** Kho của bản demo: mọi khoá đều mang tiền tố riêng nên không chạm tới dữ liệu thật */
class DemoKV implements KV {
  mode: StorageMode;
  constructor(private inner: KV) {
    this.mode = inner.mode;
  }
  private k(key: string) {
    return `demo:${key}`;
  }
  hgetall(key: string) {
    return this.inner.hgetall(this.k(key));
  }
  hget(key: string, field: string) {
    return this.inner.hget(this.k(key), field);
  }
  hset(key: string, field: string, value: string) {
    return this.inner.hset(this.k(key), field, value);
  }
  hdel(key: string, field: string) {
    return this.inner.hdel(this.k(key), field);
  }
  get(key: string) {
    return this.inner.get(this.k(key));
  }
  set(key: string, value: string) {
    return this.inner.set(this.k(key), value);
  }
  incr(key: string) {
    return this.inner.incr(this.k(key));
  }
  del(key: string) {
    return this.inner.del(this.k(key));
  }
}

// Giữ một thể hiện duy nhất cho cả tiến trình (các route được đóng gói riêng vẫn dùng chung).
const g = globalThis as unknown as { __vpaKV?: KV };

export function kv(): KV {
  if (g.__vpaKV) return g.__vpaKV;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    g.__vpaKV = new RedisKV(url, token);
  } else if (process.env.VERCEL) {
    g.__vpaKV = new FileKV("/tmp/vanphongao-data.json", "tmp");
  } else {
    const file = process.env.DATA_FILE || path.join(process.cwd(), ".data", "vanphongao.json");
    g.__vpaKV = new FileKV(file, "file");
  }
  if (isDemo()) g.__vpaKV = new DemoKV(g.__vpaKV);
  return g.__vpaKV;
}
