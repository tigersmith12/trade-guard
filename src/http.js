// Small fetch wrapper with timeout, JSON parsing and one retry on 429/5xx.
export async function getJson(url, { headers = {}, timeoutMs = 12000, retries = 1, method = 'GET', body } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const text = await res.text();
      let data;
      try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
      if (res.ok) return data;
      const err = new Error(`HTTP ${res.status} from ${new URL(url).host}: ${data?.status?.error_message || data?.error || text.slice(0, 160)}`);
      err.status = res.status;
      lastErr = err;
      if (!(res.status === 429 || res.status >= 500)) throw err;
    } catch (e) {
      lastErr = e.name === 'AbortError' ? new Error(`Timeout calling ${new URL(url).host}`) : e;
      if (lastErr.status && !(lastErr.status === 429 || lastErr.status >= 500)) throw lastErr;
    } finally {
      clearTimeout(t);
    }
    if (attempt < retries) await new Promise(r => setTimeout(r, 1200 * (attempt + 1)));
  }
  throw lastErr;
}
