import { readFileSync } from 'node:fs';

const PAGE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

// Why a sign-in did not work, in words of our own, so it can go to the log.
export class Refused extends Error {}

// The file Google offers for download, or null when there is none that works.
export function readKeys(path) {
  try {
    const { client_id: id, client_secret: secret } = JSON.parse(readFileSync(path, 'utf8')).web;
    return typeof id === 'string' && typeof secret === 'string' && id && secret ? { id, secret } : null;
  } catch { return null; }
}

// Checks what an ID token says and returns the account's number. Its signature is not checked, because it came straight
// from Google over TLS and not through the browser (OpenID Connect Core 3.1.3.7).
export function numberIn(token, { id, nonce, now }) {
  let claims;
  try { claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); } catch { throw new Refused('no readable token'); }
  const { iss, aud, azp, exp, sub } = claims ?? {};
  if (!ISSUERS.includes(iss)) throw new Refused('wrong iss');
  if (aud !== id || (azp !== undefined && azp !== id)) throw new Refused('wrong aud');
  if (!Number.isFinite(exp) || exp * 1000 <= now) throw new Refused('expired');
  if (typeof nonce !== 'string' || !nonce || claims.nonce !== nonce) throw new Refused('wrong nonce');
  if (typeof sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(sub)) throw new Refused('no sub');
  return sub;
}

// Google, for the authorization code flow. `page`, `token`, `patience` and `now` are there for tests.
export class Google {
  constructor({ id, secret }, { page = PAGE, token = TOKEN, patience = 8000, now = Date.now } = {}) {
    Object.assign(this, { id, secret, page, token, patience, now });
  }

  // Where the browser goes to ask. The account chooser always shows, or nobody could change to another account.
  ask({ state, nonce, challenge, redirect }) {
    return `${this.page}?${new URLSearchParams({
      client_id: this.id, redirect_uri: redirect, response_type: 'code', scope: 'openid', prompt: 'select_account',
      state, nonce, code_challenge: challenge, code_challenge_method: 'S256',
    })}`;
  }

  // Trades the code for the account's number.
  async answer({ code, verifier, nonce, redirect }) {
    let answer;
    try {
      const res = await fetch(this.token, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(this.patience),
        body: new URLSearchParams({ client_id: this.id, client_secret: this.secret, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect }),
      });
      if (!res.ok) throw new Refused(`status ${res.status}`);
      answer = await res.json();
    } catch (error) {
      if (error instanceof Refused) throw error;
      throw new Refused(error?.name === 'TimeoutError' ? 'no answer in time' : 'no usable answer');
    }
    return numberIn(answer?.id_token, { id: this.id, nonce, now: this.now() });
  }
}
