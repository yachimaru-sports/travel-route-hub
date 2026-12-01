/**
 * scripts/lib/gemini.mjs
 * Gemini API 共通ヘルパー
 * - x-goog-api-key ヘッダー認証（URLにキーを露出しない）
 * - 無料枠優先（GEMINI_FREE_API_KEY）→ 上限時のみ有料枠（GEMINI_API_KEY）へ自動フォールバック
 * - Gemini 3.8 Flash / 3.5 Flash-Lite 優先 ＋ 404時のモデル自動フォールバック
 * - 2サイト合算安全上限¥1,200（絶対上限¥1,500）のうちTravel配分¥400でハードストップ
 */
import fs from 'node:fs';
import path from 'node:path';
import { nowJstParts } from './changelog.mjs';

const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const RAW_FREE_KEY = (process.env.GEMINI_FREE_API_KEY || '').trim();
const GEMINI_FREE_API_KEY = RAW_FREE_KEY && RAW_FREE_KEY !== GEMINI_API_KEY ? RAW_FREE_KEY : '';
const USAGE_PATH = 'src/data/gemini_usage.json';

const DEFAULT_MONTHLY_BUDGET_YEN = 400; // 2サイト合算安全上限¥1,200（絶対上限¥1,500）のうちTravel配分¥400
const HARD_MAX_YEN = 1500;
const DEFAULT_DAILY_LIMIT = 40;
const DEFAULT_USD_TO_JPY = 158.3;
const RETENTION_DAYS = 35;

const SEARCH_MODEL_FALLBACKS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];
const TEXT_MODEL_FALLBACKS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash'];

let freeQuotaExhausted = false;
let paidQuotaExhausted = false;
let budgetWarned = false;

const sessionStats = {
  requests: 0,
  freeRequests: 0,
  paidRequests: 0,
  groundedRequests: 0,
  inputTokens: 0,
  outputTokens: 0,
  thinkingTokens: 0,
  costYen: 0,
  worstCaseCostYen: 0,
  byPurpose: {},
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseEnvNumber(name, fallback, min = 0) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const num = Number(raw);
  return Number.isFinite(num) && num >= min ? num : fallback;
}

function getConfig() {
  return {
    budgetLimitYen: parseEnvNumber('GEMINI_MONTHLY_BUDGET_YEN', DEFAULT_MONTHLY_BUDGET_YEN, 0),
    dailyRequestLimit: parseEnvNumber('GEMINI_DAILY_LIMIT', DEFAULT_DAILY_LIMIT, 0),
    usdToJpy: parseEnvNumber('GEMINI_USD_TO_JPY', DEFAULT_USD_TO_JPY, 1),
  };
}

function roundYen(value) {
  return Math.round((Number(value) || 0) * 10000) / 10000;
}

function createEmptyUsage(month, config, isoJst) {
  return {
    month,
    budgetLimitYen: config.budgetLimitYen,
    hardMaxYen: HARD_MAX_YEN,
    dailyRequestLimit: config.dailyRequestLimit,
    usdToJpy: config.usdToJpy,
    totalRequests: 0,
    freeRequests: 0,
    paidRequests: 0,
    totalGroundedRequests: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalThinkingTokens: 0,
    estimatedCostYen: 0,
    estimatedWorstCaseYen: 0,
    dailyRequests: {},
    byPurpose: {},
    lastUpdatedAt: isoJst,
  };
}

function pruneDailyRequests(dailyRequests, currentDate) {
  const keys = Object.keys(dailyRequests || {}).sort();
  if (keys.length <= RETENTION_DAYS) return dailyRequests || {};
  const cutoffMs = new Date(`${currentDate}T00:00:00+09:00`).getTime() - RETENTION_DAYS * 86400000;
  const pruned = {};
  for (const key of keys) {
    const ms = new Date(`${key}T00:00:00+09:00`).getTime();
    if (!Number.isNaN(ms) && ms >= cutoffMs) {
      pruned[key] = dailyRequests[key];
    }
  }
  return pruned;
}

function loadUsage(now = new Date()) {
  const { date, isoJst } = nowJstParts(now);
  const currentMonth = date.slice(0, 7);
  const config = getConfig();

  let data = null;
  try {
    if (fs.existsSync(USAGE_PATH)) {
      data = JSON.parse(fs.readFileSync(USAGE_PATH, 'utf-8'));
    }
  } catch {
    data = null;
  }

  if (!data || data.month !== currentMonth) {
    return createEmptyUsage(currentMonth, config, isoJst);
  }

  return {
    ...createEmptyUsage(currentMonth, config, isoJst),
    ...data,
    month: currentMonth,
    budgetLimitYen: config.budgetLimitYen,
    hardMaxYen: HARD_MAX_YEN,
    dailyRequestLimit: config.dailyRequestLimit,
    usdToJpy: config.usdToJpy,
    freeRequests: Number(data.freeRequests) || 0,
    paidRequests: Number(data.paidRequests) || 0,
    dailyRequests: data.dailyRequests || {},
    byPurpose: data.byPurpose || {},
  };
}

function saveUsage(usage) {
  fs.mkdirSync(path.dirname(USAGE_PATH), { recursive: true });
  fs.writeFileSync(USAGE_PATH, JSON.stringify(usage, null, 2) + '\n', 'utf-8');
}

/** 日付・モデル別料金表（2026年内特別価格 / 2027年〜標準価格を自動切替） */
function getPricing(model, dateStr) {
  const is2027OrLater = String(dateStr || '') >= '2027-01-01';
  if (model === 'gemini-3.8-flash') {
    return is2027OrLater
      ? { inputPer1M: 1.50, outputPer1M: 7.50, groundingPer1k: 14.0, freeGroundingMonthly: 5000 }
      : { inputPer1M: 0.75, outputPer1M: 3.75, groundingPer1k: 14.0, freeGroundingMonthly: 5000 };
  }
  if (model === 'gemini-3.5-flash-lite') {
    return { inputPer1M: 0.30, outputPer1M: 2.50, groundingPer1k: 14.0, freeGroundingMonthly: 5000 };
  }
  if (model === 'gemini-3.5-flash') {
    return { inputPer1M: 0.75, outputPer1M: 3.75, groundingPer1k: 14.0, freeGroundingMonthly: 5000 };
  }
  return { inputPer1M: 0.30, outputPer1M: 2.50, groundingPer1k: 35.0, freeGroundingRpd: 1500 };
}

function extractTokenCounts(usageMetadata) {
  const inputTokens = Number(usageMetadata?.promptTokenCount) || 0;
  const candidatesTokens = Number(usageMetadata?.candidatesTokenCount) || 0;
  const thinkingTokens = Number(usageMetadata?.thoughtsTokenCount) || 0;
  const totalTokens = Number(usageMetadata?.totalTokenCount) || 0;
  const billableOutputTokens = Math.max(
    candidatesTokens + thinkingTokens,
    Math.max(0, totalTokens - inputTokens)
  );
  return { inputTokens, billableOutputTokens, thinkingTokens };
}

function recordUsage({ model, purpose, grounded, tier, usageMetadata }) {
  const now = new Date();
  const { date, isoJst } = nowJstParts(now);
  const usage = loadUsage(now);
  const pricing = getPricing(model, date);
  const { inputTokens, billableOutputTokens, thinkingTokens } = extractTokenCounts(usageMetadata);

  const dayEntry = usage.dailyRequests[date] || {
    requests: 0,
    freeRequests: 0,
    paidRequests: 0,
    grounded: 0,
    inputTokens: 0,
    outputTokens: 0,
    costYen: 0,
  };

  let requestCostYen = 0;
  let requestWorstYen = 0;

  if (tier === 'paid') {
    const tokenUsd =
      (inputTokens / 1_000_000) * pricing.inputPer1M +
      (billableOutputTokens / 1_000_000) * pricing.outputPer1M;

    let groundingUsd = 0;
    if (grounded) {
      if (pricing.freeGroundingMonthly) {
        const nextMonthlyGrounded = (usage.totalGroundedRequests || 0) + 1;
        if (nextMonthlyGrounded > pricing.freeGroundingMonthly) {
          groundingUsd = pricing.groundingPer1k / 1000;
        }
      } else {
        const nextPaidGroundedToday = (dayEntry.grounded || 0) + 1;
        if (nextPaidGroundedToday > (pricing.freeGroundingRpd || 1500)) {
          groundingUsd = pricing.groundingPer1k / 1000;
        }
      }
    }
    const worstGroundingUsd = grounded ? pricing.groundingPer1k / 1000 : 0;

    requestCostYen = (tokenUsd + groundingUsd) * usage.usdToJpy;
    requestWorstYen = (tokenUsd + worstGroundingUsd) * usage.usdToJpy;
  }

  usage.totalRequests += 1;
  if (tier === 'free') usage.freeRequests += 1;
  else usage.paidRequests += 1;

  if (grounded) usage.totalGroundedRequests += 1;
  usage.totalInputTokens += inputTokens;
  usage.totalOutputTokens += billableOutputTokens;
  usage.totalThinkingTokens += thinkingTokens;
  usage.estimatedCostYen = roundYen(usage.estimatedCostYen + requestCostYen);
  usage.estimatedWorstCaseYen = roundYen(usage.estimatedWorstCaseYen + requestWorstYen);

  dayEntry.requests += 1;
  dayEntry.freeRequests = (dayEntry.freeRequests || 0) + (tier === 'free' ? 1 : 0);
  dayEntry.paidRequests = (dayEntry.paidRequests || 0) + (tier === 'paid' ? 1 : 0);
  if (grounded) dayEntry.grounded += 1;
  dayEntry.inputTokens += inputTokens;
  dayEntry.outputTokens += billableOutputTokens;
  dayEntry.costYen = roundYen(dayEntry.costYen + requestCostYen);
  usage.dailyRequests[date] = dayEntry;
  usage.dailyRequests = pruneDailyRequests(usage.dailyRequests, date);

  const pKey = purpose || 'other';
  const pEntry = usage.byPurpose[pKey] || {
    requests: 0,
    freeRequests: 0,
    paidRequests: 0,
    grounded: 0,
    inputTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    costYen: 0,
  };
  pEntry.requests += 1;
  pEntry.freeRequests = (pEntry.freeRequests || 0) + (tier === 'free' ? 1 : 0);
  pEntry.paidRequests = (pEntry.paidRequests || 0) + (tier === 'paid' ? 1 : 0);
  if (grounded) pEntry.grounded += 1;
  pEntry.inputTokens += inputTokens;
  pEntry.outputTokens += billableOutputTokens;
  pEntry.thinkingTokens += thinkingTokens;
  pEntry.costYen = roundYen(pEntry.costYen + requestCostYen);
  usage.byPurpose[pKey] = pEntry;
  usage.lastUpdatedAt = isoJst;

  saveUsage(usage);

  sessionStats.requests += 1;
  if (tier === 'free') sessionStats.freeRequests += 1;
  else sessionStats.paidRequests += 1;
  if (grounded) sessionStats.groundedRequests += 1;
  sessionStats.inputTokens += inputTokens;
  sessionStats.outputTokens += billableOutputTokens;
  sessionStats.thinkingTokens += thinkingTokens;
  sessionStats.costYen = roundYen(sessionStats.costYen + requestCostYen);
  sessionStats.worstCaseCostYen = roundYen(sessionStats.worstCaseCostYen + requestWorstYen);

  const sp = sessionStats.byPurpose[pKey] || {
    requests: 0,
    freeRequests: 0,
    paidRequests: 0,
    grounded: 0,
    inputTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    costYen: 0,
  };
  sp.requests += 1;
  sp.freeRequests = (sp.freeRequests || 0) + (tier === 'free' ? 1 : 0);
  sp.paidRequests = (sp.paidRequests || 0) + (tier === 'paid' ? 1 : 0);
  if (grounded) sp.grounded += 1;
  sp.inputTokens += inputTokens;
  sp.outputTokens += billableOutputTokens;
  sp.thinkingTokens += thinkingTokens;
  sp.costYen = roundYen(sp.costYen + requestCostYen);
  sessionStats.byPurpose[pKey] = sp;
}

export function canUseFreeTier() {
  if (!GEMINI_FREE_API_KEY || freeQuotaExhausted) return false;
  const now = new Date();
  const { date } = nowJstParts(now);
  const usage = loadUsage(now);
  const todayTotal = usage.dailyRequests[date]?.requests || 0;
  return todayTotal < usage.dailyRequestLimit * 2;
}

export function canUsePaidTier({ silent = false } = {}) {
  if (!GEMINI_API_KEY || paidQuotaExhausted) return false;

  const now = new Date();
  const { date } = nowJstParts(now);
  const usage = loadUsage(now);

  if (usage.estimatedCostYen >= usage.budgetLimitYen) {
    if (!silent && !budgetWarned) {
      budgetWarned = true;
      console.warn(
        `🛑 月間予算上限到達により有料API呼び出しをスキップしました（累計 ¥${usage.estimatedCostYen.toFixed(
          2
        )} / 安全上限 ¥${usage.budgetLimitYen}・絶対上限 ¥${usage.hardMaxYen}）`
      );
    }
    return false;
  }

  const dayEntry = usage.dailyRequests[date];
  const todayPaidCount = dayEntry?.paidRequests ?? dayEntry?.requests ?? 0;
  if (todayPaidCount >= usage.dailyRequestLimit) {
    if (!silent && !budgetWarned) {
      budgetWarned = true;
      console.warn(
        `🛑 本日の有料リクエスト上限到達によりAPI呼び出しをスキップしました（本日 ${todayPaidCount}回 / 上限 ${usage.dailyRequestLimit}回）`
      );
    }
    return false;
  }

  return true;
}

export function canCallGemini({ silent = false } = {}) {
  return canUseFreeTier() || canUsePaidTier({ silent });
}

export function hasGeminiKey() {
  return canCallGemini({ silent: false });
}

function buildModelQueue(initialModel, useSearch) {
  const base = useSearch ? SEARCH_MODEL_FALLBACKS : TEXT_MODEL_FALLBACKS;
  const list = initialModel ? [initialModel, ...base] : [...base];
  return [...new Set(list)];
}

/** モデル世代に応じた thinkingConfig を構築（3系は thinkingLevel、2.5系は thinkingBudget） */
function buildThinkingConfig(model, thinkingBudget) {
  if (/^gemini-3/i.test(model)) {
    return { thinkingLevel: 'low' };
  }
  return { thinkingBudget };
}

async function sendSingleTierRequest({
  tier,
  apiKey,
  prompt,
  initialModel,
  temperature,
  timeoutMs,
  tries,
  thinkingBudget,
  maxOutputTokens,
  useSearch,
  purpose,
}) {
  const models = buildModelQueue(initialModel, useSearch);

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const activeModel = models[mIdx];
    let includeThinking = thinkingBudget !== null && thinkingBudget !== undefined;

    for (let i = 0; i < tries; i++) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${activeModel}:generateContent`;

      const generationConfig = { temperature };
      if (includeThinking) {
        generationConfig.thinkingConfig = buildThinkingConfig(activeModel, thinkingBudget);
      }
      if (typeof maxOutputTokens === 'number' && maxOutputTokens > 0) {
        generationConfig.maxOutputTokens =
          includeThinking && /^gemini-3/i.test(activeModel)
            ? maxOutputTokens + 1024
            : maxOutputTokens;
      }

      const payload = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig,
      };
      if (useSearch) {
        payload.tools = [{ google_search: {} }];
      }

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (res.status === 400) {
          const errBody = await res.text().catch(() => '');
          const authOrInvalid = /API_KEY_INVALID|API key not valid/i.test(errBody);
          if (includeThinking && !authOrInvalid) {
            includeThinking = false;
            console.warn(`⚠️ ${activeModel} の thinkingConfig を外して再試行します`);
            i = Math.max(-1, i - 1);
            continue;
          }
          return {
            ok: false,
            status: res.status,
            authOrInvalid,
            message: errBody.slice(0, 180),
          };
        }

        if (res.status === 404) {
          if (mIdx + 1 < models.length) {
            console.warn(`⚠️ ${activeModel} が利用不可(404)のため ${models[mIdx + 1]} へ切り替えます`);
            break;
          }
          const errBody = await res.text().catch(() => '');
          return { ok: false, status: 404, message: errBody.slice(0, 180) };
        }

        if (res.status === 401 || res.status === 403) {
          const errBody = await res.text().catch(() => '');
          return { ok: false, status: res.status, authOrInvalid: true, message: errBody.slice(0, 180) };
        }

        if (res.status === 429) {
          const body = await res.text().catch(() => '');
          const dailyExhausted = /per day|free_tier|limit:\s*20|quota|PerDay|GenerateRequestsPerDay/i.test(
            body
          );
          if (!dailyExhausted && i + 1 < tries) {
            await sleep(3000 * (i + 1));
            continue;
          }
          return { ok: false, status: 429, dailyExhausted: true, message: body.slice(0, 180) };
        }

        if (res.status >= 500) {
          if (i + 1 < tries) {
            await sleep(2000 * (i + 1));
            continue;
          }
          return { ok: false, status: res.status, message: `Server Error ${res.status}` };
        }

        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          return { ok: false, status: res.status, message: errBody.slice(0, 180) };
        }

        const data = await res.json();
        recordUsage({
          model: activeModel,
          purpose,
          grounded: Boolean(useSearch),
          tier,
          usageMetadata: data.usageMetadata,
        });

        const parts = data.candidates?.[0]?.content?.parts || [];
        return { ok: true, text: parts.map((p) => p.text || '').join('\n').trim() };
      } catch (err) {
        if (i + 1 < tries) {
          await sleep(1500);
        } else {
          return { ok: false, status: 0, message: err?.message || 'タイムアウト' };
        }
      }
    }
  }
  return { ok: false, status: 404, message: '利用可能なモデルが見つかりません' };
}

async function callGeminiApi({
  prompt,
  model,
  temperature,
  timeoutMs,
  tries,
  thinkingBudget,
  maxOutputTokens,
  useSearch,
  purpose,
}) {
  if (!canCallGemini()) return '';

  if (canUseFreeTier()) {
    const freeRes = await sendSingleTierRequest({
      tier: 'free',
      apiKey: GEMINI_FREE_API_KEY,
      prompt,
      initialModel: model,
      temperature,
      timeoutMs,
      tries,
      thinkingBudget,
      maxOutputTokens,
      useSearch,
      purpose,
    });
    if (freeRes.ok) return freeRes.text;

    if (freeRes.status === 429 || freeRes.authOrInvalid) {
      freeQuotaExhausted = true;
      const reason = freeRes.status === 429 ? '無料枠上限到達' : `無料枠キー利用不可(${freeRes.status})`;
      if (canUsePaidTier({ silent: true })) {
        console.warn(`🔄 ${reason}のため、有料クレジット枠へ自動切替して継続します`);
      } else {
        console.warn(`⚠️ ${reason}です。利用可能な有料枠がないためスキップします`);
        return '';
      }
    } else {
      console.warn(`⚠️ 無料枠API通信エラー (${freeRes.status}): ${freeRes.message}`);
      if (!canUsePaidTier({ silent: true })) return '';
      console.warn('🔄 有料クレジット枠へフォールバックして再試行します');
    }
  }

  if (!canUsePaidTier()) return '';

  const paidRes = await sendSingleTierRequest({
    tier: 'paid',
    apiKey: GEMINI_API_KEY,
    prompt,
    initialModel: model,
    temperature,
    timeoutMs,
    tries,
    thinkingBudget,
    maxOutputTokens,
    useSearch,
    purpose,
  });
  if (paidRes.ok) return paidRes.text;

  if (paidRes.status === 429 && paidRes.dailyExhausted) {
    paidQuotaExhausted = true;
    console.warn('⚠️ 有料枠APIの1日上限に達したため、RSS・定期ルールのみで継続します');
  } else {
    console.warn(`⚠️ Gemini API エラー (${paidRes.status}): ${paidRes.message}`);
  }
  return '';
}

/** Google Search Grounding 付きの検索・抽出呼び出し（デフォルト: gemini-3.8-flash / 自動フォールバック） */
export async function askGeminiSearch(
  prompt,
  {
    model = 'gemini-3.8-flash',
    temperature = 0.1,
    timeoutMs = 30000,
    tries = 2,
    thinkingBudget = 0,
    maxOutputTokens = 1600,
    purpose = 'sales_search',
  } = {}
) {
  return callGeminiApi({
    prompt,
    model,
    temperature,
    timeoutMs,
    tries,
    thinkingBudget,
    maxOutputTokens,
    useSearch: true,
    purpose,
  });
}

/** 検索なしの文章・JSON生成呼び出し（デフォルト: gemini-3.5-flash-lite / 自動フォールバック） */
export async function askGeminiText(
  prompt,
  {
    model = 'gemini-3.5-flash-lite',
    temperature = 0.2,
    timeoutMs = 25000,
    tries = 2,
    thinkingBudget = 0,
    maxOutputTokens = 1400,
    purpose = 'seo_guide',
  } = {}
) {
  return callGeminiApi({
    prompt,
    model,
    temperature,
    timeoutMs,
    tries,
    thinkingBudget,
    maxOutputTokens,
    useSearch: false,
    purpose,
  });
}

export function extractJson(text) {
  if (!text) return null;
  const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const m = cleaned.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

export function getSessionUsageSummary() {
  return { ...sessionStats, byPurpose: { ...sessionStats.byPurpose } };
}

export function getMonthlyUsageSummary() {
  return loadUsage(new Date());
}

export function formatUsageLog() {
  const s = getSessionUsageSummary();
  const m = getMonthlyUsageSummary();
  return [
    `💰 Gemini API 今回コスト: ¥${s.costYen.toFixed(
      4
    )}（計${s.requests}回: 無料${s.freeRequests}回・有料${s.paidRequests}回 / 入力${s.inputTokens.toLocaleString()}tok / 出力${s.outputTokens.toLocaleString()}tok / 思考${s.thinkingTokens.toLocaleString()}tok）`,
    `📊 当月累計 (${m.month}): ¥${m.estimatedCostYen.toFixed(4)} / 安全上限 ¥${
      m.budgetLimitYen
    }（計${m.totalRequests}回: 無料${m.freeRequests}回・有料${m.paidRequests}回 / 最大想定 ¥${m.estimatedWorstCaseYen.toFixed(
      2
    )}）`,
  ].join('\n');
}
