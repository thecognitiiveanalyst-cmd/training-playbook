// Shared Google Health API v4 client (https://developers.google.com/health).
// Pure ESM with injected env getter so Node tests can import without Deno globals.

export const GH_SCOPES = [
  "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
  "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
];
export const GH_BASE = "https://health.googleapis.com/v4";
export const CACHE_MS = 3 * 3600_000;
const STALE_MAX_MS = 24 * 3600_000;

const round1 = (n) => Math.round(n * 10) / 10;
const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const dateKey = (d) =>
  d && typeof d === "object"
    ? `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`
    : String(d ?? "").slice(0, 10);

function addDays(ymdStr, delta) {
  const d = new Date(ymdStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function buildHealthUrls(today) {
  const start = addDays(today, -7);
  const end = addDays(today, 1); // exclusive tomorrow
  const sleepFilter = `sleep.interval.civil_end_time >= "${start}" AND sleep.interval.civil_end_time < "${end}"`;
  const hrvFilter = `daily_heart_rate_variability.date >= "${start}" AND daily_heart_rate_variability.date < "${end}"`;
  const rhrFilter = `daily_resting_heart_rate.date >= "${start}" AND daily_resting_heart_rate.date < "${end}"`;
  return {
    start,
    end,
    sleep: `${GH_BASE}/users/me/dataTypes/sleep/dataPoints:reconcile?filter=${encodeURIComponent(sleepFilter)}&pageSize=25`,
    hrv: `${GH_BASE}/users/me/dataTypes/daily-heart-rate-variability/dataPoints?filter=${encodeURIComponent(hrvFilter)}`,
    rhr: `${GH_BASE}/users/me/dataTypes/daily-resting-heart-rate/dataPoints?filter=${encodeURIComponent(rhrFilter)}`,
  };
}

export function summarizeHealth({ sleepJson, hrvJson, rhrJson, today }) {
  // Sleep: prefer mainSleep entries from :reconcile
  const rawSleep = (sleepJson?.dataPoints ?? []).map((p) => p?.sleep ?? p).filter((s) => s && (s.minutesAsleep != null || s.sleepSummary?.stageSummaries));
  const hasMain = rawSleep.some((s) => s.metadata?.mainSleep === true);
  const sleeps = rawSleep
    .filter((s) => (hasMain ? s.metadata?.mainSleep === true : s.metadata?.mainSleep !== false))
    .map((s) => {
      const stages = s.sleepSummary?.stageSummaries ?? [];
      const stageMin = (t) => {
        const hit = stages.find((x) => x?.type === t);
        return hit ? Number(hit.minutes) || 0 : null;
      };
      const mins = s.minutesAsleep != null
        ? Number(s.minutesAsleep)
        : (stageMin("LIGHT") ?? 0) + (stageMin("DEEP") ?? 0) + (stageMin("REM") ?? 0);
      const stamp = String(s.interval?.civilEndTime ?? s.interval?.endTime ?? s.endTime ?? "");
      return { stamp, mins: Number.isFinite(mins) && mins > 0 ? mins : 0, deep: stageMin("DEEP"), rem: stageMin("REM") };
    })
    .filter((s) => s.mins > 0)
    .sort((a, b) => b.stamp.localeCompare(a.stamp));

  const lastNightSleepHrs = sleeps.length ? round1(sleeps[0].mins / 60) : null;
  const avg7dSleepHrs = sleeps.length ? round1(avg(sleeps.map((s) => s.mins)) / 60) : null;
  const lastNightDeepMin = sleeps.length && sleeps[0].deep != null ? Math.round(sleeps[0].deep) : null;
  const lastNightRemMin = sleeps.length && sleeps[0].rem != null ? Math.round(sleeps[0].rem) : null;

  // Daily HRV
  const hrvs = (hrvJson?.dataPoints ?? [])
    .map((p) => p?.dailyHeartRateVariability ?? p)
    .map((h) => ({ date: dateKey(h?.date), ms: Number(h?.averageHeartRateVariabilityMilliseconds) }))
    .filter((h) => h.date && Number.isFinite(h.ms) && h.ms > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const latestHrvMs = hrvs.length ? Math.round(hrvs[0].ms) : null;
  const avg7dHrvMs = hrvs.length ? Math.round(avg(hrvs.map((h) => h.ms))) : null;
  const hrvBase = hrvs.length >= 3 ? avg(hrvs.slice(1).map((h) => h.ms)) : hrvs.length ? avg(hrvs.map((h) => h.ms)) : null;
  const hrvDeltaPct = latestHrvMs != null && hrvBase ? Math.round(((hrvs[0].ms - hrvBase) / hrvBase) * 100) : null;

  // Daily RHR
  const rhrs = (rhrJson?.dataPoints ?? [])
    .map((p) => p?.dailyRestingHeartRate ?? p)
    .map((r) => ({ date: dateKey(r?.date), bpm: Number(r?.beatsPerMinute) }))
    .filter((r) => r.date && Number.isFinite(r.bpm) && r.bpm > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const latestRhrBpm = rhrs.length ? Math.round(rhrs[0].bpm) : null;
  const avg7dRhrBpm = rhrs.length ? round1(avg(rhrs.map((r) => r.bpm))) : null;
  const rhrBase = rhrs.length >= 3 ? avg(rhrs.slice(1).map((r) => r.bpm)) : rhrs.length ? avg(rhrs.map((r) => r.bpm)) : null;
  const rhrDeltaBpm = latestRhrBpm != null && rhrBase != null ? round1(rhrs[0].bpm - rhrBase) : null;

  if (lastNightSleepHrs == null && latestHrvMs == null && latestRhrBpm == null) return null;

  const reasons = [];
  if (lastNightSleepHrs != null && lastNightSleepHrs < 6.5) reasons.push("low_sleep");
  if (hrvDeltaPct != null && hrvDeltaPct <= -15) reasons.push("low_hrv");
  if (rhrDeltaBpm != null && rhrDeltaBpm >= 4) reasons.push("high_rhr");

  return {
    asOf: today ?? new Date().toISOString().slice(0, 10),
    lastNightSleepHrs,
    avg7dSleepHrs,
    lastNightDeepMin,
    lastNightRemMin,
    latestHrvMs,
    avg7dHrvMs,
    hrvDeltaPct,
    latestRhrBpm,
    avg7dRhrBpm,
    rhrDeltaBpm,
    flag: reasons.length ? reasons.join(",") : "normal",
    counts: { sleep: sleeps.length, hrv: hrvs.length, rhr: rhrs.length },
  };
}

function sbHeaders(env) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

export async function readIntegration(userId, env, fetchImpl = fetch) {
  const url = `${env("SUPABASE_URL")}/rest/v1/user_integrations?user_id=eq.${encodeURIComponent(userId)}&provider=eq.google_health&select=*`;
  const r = await fetchImpl(url, { headers: sbHeaders(env), signal: AbortSignal.timeout(5_000) });
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

export async function upsertIntegration(row, env, fetchImpl = fetch) {
  const url = `${env("SUPABASE_URL")}/rest/v1/user_integrations?on_conflict=user_id,provider`;
  return await fetchImpl(url, {
    method: "POST",
    headers: { ...sbHeaders(env), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(5_000),
  });
}

async function patchIntegration(userId, patch, env, fetchImpl = fetch) {
  const url = `${env("SUPABASE_URL")}/rest/v1/user_integrations?user_id=eq.${encodeURIComponent(userId)}&provider=eq.google_health`;
  await fetchImpl(url, {
    method: "PATCH",
    headers: sbHeaders(env),
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(5_000),
  }).catch(() => {});
}

export async function deleteIntegration(userId, env, fetchImpl = fetch) {
  const url = `${env("SUPABASE_URL")}/rest/v1/user_integrations?user_id=eq.${encodeURIComponent(userId)}&provider=eq.google_health`;
  return await fetchImpl(url, { method: "DELETE", headers: sbHeaders(env), signal: AbortSignal.timeout(5_000) });
}

export async function getBiometrics(userId, env, { force = false, today = null, fetchImpl = fetch } = {}) {
  try {
    if (!env("GOOGLE_HEALTH_CLIENT_ID") || !env("GOOGLE_HEALTH_CLIENT_SECRET") || !env("SUPABASE_SERVICE_ROLE_KEY")) {
      return { status: "unconfigured", biometrics: null, cachedAt: null };
    }
    const row = await readIntegration(userId, env, fetchImpl);
    if (!row || !row.refresh_token) return { status: "none", biometrics: null, cachedAt: null };
    if (row.status === "expired") return { status: "expired", biometrics: null, cachedAt: row.cached_at ?? null };

    const cachedAge = row.cached_at ? Date.now() - Date.parse(row.cached_at) : Infinity;
    if (!force && row.cached_summary && cachedAge < CACHE_MS) {
      return { status: "connected", biometrics: row.cached_summary, cachedAt: row.cached_at };
    }

    let accessToken = row.access_token;
    let expiresAt = row.expires_at;
    const tokenExpired = !accessToken || !expiresAt || Date.parse(expiresAt) - 60_000 <= Date.now();
    if (tokenExpired) {
      const tr = await fetchImpl("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: env("GOOGLE_HEALTH_CLIENT_ID"),
          client_secret: env("GOOGLE_HEALTH_CLIENT_SECRET"),
          refresh_token: row.refresh_token,
          grant_type: "refresh_token",
        }),
        signal: AbortSignal.timeout(6_000),
      });
      const tj = await tr.json().catch(() => ({}));
      if (!tr.ok) {
        if (tr.status === 400 || tr.status === 401 || tj.error === "invalid_grant") {
          await patchIntegration(userId, { status: "expired", access_token: null, expires_at: null }, env, fetchImpl);
          return { status: "expired", biometrics: null, cachedAt: row.cached_at ?? null };
        }
        return {
          status: "connected",
          biometrics: cachedAge < STALE_MAX_MS ? row.cached_summary : null,
          cachedAt: row.cached_at ?? null,
        };
      }
      accessToken = tj.access_token;
      expiresAt = new Date(Date.now() + (Number(tj.expires_in) || 3600) * 1000).toISOString();
    }

    const day = today || new Date().toISOString().slice(0, 10);
    const urls = buildHealthUrls(day);
    const auth = { Authorization: `Bearer ${accessToken}`, Accept: "application/json" };
    const grab = async (url, label) => {
      try {
        const r = await fetchImpl(url, { headers: auth, signal: AbortSignal.timeout(8_000) });
        if (!r.ok) {
          console.error("gh-api", label, r.status);
          if (r.status === 401) return { __unauth: true };
          return null;
        }
        return await r.json();
      } catch (e) {
        console.error("gh-api", label, String(e).slice(0, 120));
        return null;
      }
    };
    const [sleepJson, hrvJson, rhrJson] = await Promise.all([grab(urls.sleep, "sleep"), grab(urls.hrv, "hrv"), grab(urls.rhr, "rhr")]);
    if (sleepJson?.__unauth || hrvJson?.__unauth || rhrJson?.__unauth) {
      await patchIntegration(userId, { status: "expired", access_token: null, expires_at: null }, env, fetchImpl);
      return { status: "expired", biometrics: null, cachedAt: row.cached_at ?? null };
    }

    const summary = summarizeHealth({ sleepJson, hrvJson, rhrJson, today: day });
    const nowIso = new Date().toISOString();
    if (summary || sleepJson || hrvJson || rhrJson) {
      await patchIntegration(userId, {
        status: "connected",
        access_token: accessToken,
        expires_at: expiresAt,
        cached_summary: summary ?? row.cached_summary ?? null,
        cached_at: nowIso,
      }, env, fetchImpl);
      return { status: "connected", biometrics: summary ?? row.cached_summary ?? null, cachedAt: nowIso };
    }
    return {
      status: "connected",
      biometrics: cachedAge < STALE_MAX_MS ? row.cached_summary : null,
      cachedAt: row.cached_at ?? null,
    };
  } catch {
    return { status: "error", biometrics: null, cachedAt: null };
  }
}
