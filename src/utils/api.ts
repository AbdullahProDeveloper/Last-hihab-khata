// =====================================================================
// Smart Shop Management Pro — Google Apps Script ক্লাউড API হেল্পার
// অফলাইন থাকলে isNetworkError() দ্রুত শনাক্ত করে অফলাইন কিউতে পাঠায়।
// =====================================================================

// ইন্টারনেট সংযোগ বিচ্ছিন্ন বা টাইমআউট এরর শনাক্ত করা
export function isNetworkError(err: unknown): boolean {
  if (!navigator.onLine) return true;
  const msg = String((err as Error)?.message || err || '');
  return /failed to fetch|networkerror|load failed|timeout|abort/i.test(msg);
}

// Apps Script Web App-এ POST রিকোয়েস্ট পাঠানো (৩০ সেকেন্ড টাইমআউটসহ)
export async function gasApi<T = Record<string, unknown>>(
  apiUrl: string,
  token: string,
  action: string,
  data: Record<string, unknown> = {},
  workspaceUserId?: string,
): Promise<T & {ok: boolean; error?: string}> {
  if (!apiUrl) throw new Error('Apps Script Web App URL not configured.');
  const bodyObj: Record<string, unknown> = {action, data, token};
  if (workspaceUserId) bodyObj.workspaceUserId = workspaceUserId;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {'Content-Type': 'text/plain;charset=utf-8'},
      body: JSON.stringify(bodyObj),
      signal: controller.signal,
    });
    const json = (await res.json()) as T & {ok: boolean; error?: string};
    if (!json.ok) {
      throw new Error(json.error || 'Request failed');
    }
    return json;
  } finally {
    window.clearTimeout(timeout);
  }
}
