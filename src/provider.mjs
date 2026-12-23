// SPDX-License-Identifier: AGPL-3.0-or-later
// Server-side client for the pinned upstream REST contract. No cloud relay.
export class PublishingError extends Error {
  constructor(status, code, retryAfter = null) {
    super('Publishing API request failed (' + status + ', ' + code + ')');
    this.name = 'PublishingError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}
const uuid = value => {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new TypeError('Expected UUID');
  return value;
};
const idempotency = value => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) throw new TypeError('A stable idempotency key is required');
  return value;
};
export function createPublishingClient({baseUrl, apiKey, fetcher = globalThis.fetch, timeoutMs = 15000}) {
  // Only construct from an operator-configured endpoint, not a browser-supplied URL.
  const origin = new URL(baseUrl);
  const local = ['localhost','127.0.0.1','[::1]'].includes(origin.hostname);
  if ((origin.protocol !== 'https:' && !(local && origin.protocol === 'http:')) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash)
    throw new TypeError('Use an HTTPS origin or a local HTTP origin');
  if (typeof apiKey !== 'string' || !/^pst_[a-z2-7]{12}_[A-Za-z0-9_-]{43}$/.test(apiKey))
    throw new TypeError('A normal Postory REST API key is required');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 60000)
    throw new TypeError('Invalid timeout');
  async function request(method, path, body, key) {
    const headers = {Authorization:'Bearer '+apiKey, Accept:'application/json', 'User-Agent':'independent-publishing-client/0.1'};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (key !== undefined) headers['Idempotency-Key'] = idempotency(key);
    let res;
    try {
      res = await fetcher(origin.origin+'/api/v1'+path, {
        method, headers, redirect:'error', signal:AbortSignal.timeout(timeoutMs),
        ...(body === undefined ? {} : {body:JSON.stringify(body)})
      });
    } catch { throw new PublishingError(503,'transport_error'); }
    if (!res.ok) {
      // Never include upstream response bodies or tokens in errors/logs.
      const retry = res.headers.get('retry-after');
      throw new PublishingError(res.status,'upstream_error', retry && /^\d{1,8}$/.test(retry) ? Number(retry) : null);
    }
    try { return await res.json(); }
    catch { throw new PublishingError(502,'invalid_response'); }
  }
  const draft = id => '/drafts/'+uuid(id);
  return Object.freeze({
    accounts: () => request('GET','/accounts'),
    getDraft: id => request('GET',draft(id)),
    createDraft: ({text, accountIds, key}) => {
      if (typeof text !== 'string' || !text.trim() || text.length>25000) throw new TypeError('Invalid draft text');
      if (!Array.isArray(accountIds)||!accountIds.length||accountIds.length>10||new Set(accountIds).size!==accountIds.length) throw new TypeError('Select 1–10 distinct accounts');
      return request('POST','/posts',{mode:'draft',parts:[{text}],connection_ids:accountIds.map(uuid)},idempotency(key));
    },
    preflight: (id, accountId) => request('POST',draft(id)+'/preflight',accountId ? {connection_id:uuid(accountId)} : {}),
    schedule: (id,{scheduledAt,accountId,key,approved}) => {
      if (approved!==true) throw new TypeError('Explicit schedule approval required');
      if (typeof scheduledAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(scheduledAt) || !Number.isFinite(Date.parse(scheduledAt))) throw new TypeError('Use a timezone-qualified ISO timestamp');
      return request('POST',draft(id)+'/schedule',{scheduled_at:scheduledAt,...(accountId?{connection_id:uuid(accountId)}:{})},idempotency(key));
    },
    publish: (id,{confirmationToken,accountId,key,approved}) => {
      if (approved!==true || typeof confirmationToken!=='string' || !confirmationToken || confirmationToken.length>128) throw new TypeError('Approval and preflight token required');
      return request('POST',draft(id)+'/publish',{confirmation_token:confirmationToken,...(accountId?{connection_id:uuid(accountId)}:{})},idempotency(key));
    }
  });
}
