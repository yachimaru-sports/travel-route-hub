/**
 * scripts/lib/http.mjs
 * ページ取得・死活確認・RSS取得ユーティリティ
 */
export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const SOFT_404 = [
  'Page not found',
  'お探しのページは見つかりませんでした',
  '指定されたページは見つかりませんでした',
  'ページが見つかりません',
  'ご指定のページは見つかりません',
  '404 Not Found',
  'The requested URL was not found',
  'このページは存在しません',
  '404エラー',
  'お探しのページは存在しません',
  'ページは削除されました',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function decodeBody(buffer, contentType = '') {
  let enc = 'utf-8';
  const head = buffer.subarray(0, 3000).toString('latin1');
  const m =
    head.match(/charset=["']?([a-zA-Z0-9_-]+)/i) ||
    contentType.match(/charset=([a-zA-Z0-9_-]+)/i);
  if (m) {
    const cs = m[1].toLowerCase();
    if (cs.includes('euc')) enc = 'euc-jp';
    else if (
      cs.includes('shift') ||
      cs.includes('sjis') ||
      cs.includes('cp932') ||
      cs.includes('windows-31j')
    ) {
      enc = 'shift_jis';
    }
  }
  try {
    return new TextDecoder(enc).decode(buffer);
  } catch {
    return buffer.toString('utf-8');
  }
}

export function htmlToText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchPage(url, { tries = 2, timeoutMs = 12000 } = {}) {
  if (!url || !/^https?:\/\//.test(url)) {
    return { kind: 'dead', status: 0, reason: '不正なURL形式', finalUrl: url };
  }
  let last = { kind: 'blocked', status: 0, reason: '不明', finalUrl: url };
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ja,en;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      const finalUrl = res.url || url;
      if (res.status === 404 || res.status === 410) {
        return { kind: 'dead', status: res.status, reason: `HTTP ${res.status}`, finalUrl };
      }
      if (res.status >= 400) {
        last = { kind: 'blocked', status: res.status, reason: `HTTP ${res.status}`, finalUrl };
        if (i + 1 < tries) {
          await sleep(1000);
          continue;
        }
        return last;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const html = decodeBody(buf, res.headers.get('content-type') || '');
      const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = tm ? htmlToText(tm[1]) : '';
      const text = htmlToText(html);
      if (/404/.test(title) && /(not found|見つかりません|存在しません)/i.test(title)) {
        return { kind: 'dead', status: res.status, reason: `ソフト404（${title}）`, finalUrl, title };
      }
      if (text.length < 4000) {
        for (const kw of SOFT_404) {
          if (title.includes(kw) || text.includes(kw)) {
            return { kind: 'dead', status: res.status, reason: `ソフト404（${kw}）`, finalUrl, title };
          }
        }
      }
      return { kind: 'ok', status: res.status, finalUrl, title, text, html };
    } catch (e) {
      const msg = e?.cause?.code || e?.name || e?.message || String(e);
      if (
        /ENOTFOUND|EAI_AGAIN|ERR_INVALID_URL|CERT_HAS_EXPIRED/i.test(msg) &&
        i + 1 >= tries
      ) {
        return { kind: 'dead', status: 0, reason: `接続不可（${msg}）`, finalUrl: url };
      }
      last = { kind: 'blocked', status: 0, reason: msg, finalUrl: url };
      if (i + 1 < tries) await sleep(1000);
    }
  }
  return last;
}

export async function fetchText(url, timeoutMs = 10000) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/rss+xml,application/xml,text/xml,*/*' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  }
}

export { sleep };
