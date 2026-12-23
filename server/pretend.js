import { createHash } from 'node:crypto';
import { Refused, numberIn } from './google.js';

const ID = 'pretend';
const pack = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

// Stands in for Google while developing. It lets anybody in as whoever they say they are, so only server/vite.js may import it.
// `?as=ann` on /api/auth/google picks who that is. The rest of the way is the real one.
export class Pretend {
  ask({ state, nonce, challenge, redirect, as }) {
    const code = pack({ sub: `pretend-${as || 'dev'}`, nonce, challenge });
    return `${redirect}?${new URLSearchParams({ state, code })}`;
  }

  async answer({ code, verifier, nonce }) {
    let asked;
    try { asked = JSON.parse(Buffer.from(code, 'base64url').toString('utf8')); } catch { throw new Refused('no such code'); }
    if (asked?.challenge !== createHash('sha256').update(verifier).digest('base64url')) throw new Refused('wrong verifier');
    const token = `.${pack({ iss: 'accounts.google.com', aud: ID, exp: Date.now() / 1000 + 60, nonce: asked.nonce, sub: asked.sub })}.`;
    return numberIn(token, { id: ID, nonce, now: Date.now() });
  }
}
