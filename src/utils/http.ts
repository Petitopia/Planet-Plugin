export interface HttpOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  headers?: Record<string, string>
  body?: unknown
  timeoutMs?: number
}

export interface HttpResponse<T = any> {
  ok: boolean
  status: number
  data?: T
  error?: string
}

export async function fetchJson<T = any>(
  url: string,
  options: HttpOptions = {}
): Promise<HttpResponse<T>> {
  const timeoutMs = options.timeoutMs ?? 8000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'Planet-Plugin/0.1.0 (Yunzai-Bot; +https://github.com/Petitopia/Planet-Plugin)',
      ...(options.headers || {}),
    }
    let bodyStr: string | undefined
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      bodyStr = typeof options.body === 'string' ? options.body : JSON.stringify(options.body)
    }
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: bodyStr,
      signal: controller.signal,
    })
    clearTimeout(timer)
    const text = await res.text()
    let parsed: any
    try {
      parsed = text ? JSON.parse(text) : undefined
    } catch {
      parsed = text
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: parsed,
        error: parsed?.message || `HTTP ${res.status}`,
      }
    }
    return { ok: true, status: res.status, data: parsed as T }
  } catch (err: any) {
    clearTimeout(timer)
    return {
      ok: false,
      status: 0,
      error: err?.name === 'AbortError' ? `请求超时（>${timeoutMs}ms）` : err?.message || '网络请求失败',
    }
  }
}

/**
 * 指数退避状态器（用于米游社等外部抓取礼貌控制）
 */
export class BackoffTracker {
  private failures = 0
  private nextAllowedAt = 0

  constructor(
    private readonly baseCooldownMs: number,
    private readonly maxCooldownMs: number
  ) {}

  canRun(now = Date.now()): { allowed: boolean; waitSec: number } {
    if (now >= this.nextAllowedAt) return { allowed: true, waitSec: 0 }
    return { allowed: false, waitSec: Math.ceil((this.nextAllowedAt - now) / 1000) }
  }

  recordSuccess(now = Date.now()): void {
    this.failures = 0
    this.nextAllowedAt = now + this.baseCooldownMs
  }

  recordFailure(now = Date.now()): number {
    this.failures++
    const delay = Math.min(this.maxCooldownMs, this.baseCooldownMs * Math.pow(2, this.failures - 1))
    this.nextAllowedAt = now + delay
    return delay
  }

  getFailureCount(): number {
    return this.failures
  }

  reset(): void {
    this.failures = 0
    this.nextAllowedAt = 0
  }
}
