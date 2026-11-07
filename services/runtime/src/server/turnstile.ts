/** Checks a Cloudflare Turnstile token (the invisible "are you a person" check). */
export interface TurnstileVerifier {
  verify(token: string, ip: string): Promise<boolean>;
}

/** Cloudflare's documented dummy token; the fake verifier accepts only this one. */
export const TURNSTILE_TEST_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

/** For tests and local development: no account, no internet. */
export function fakeTurnstile(): TurnstileVerifier {
  return { verify: async (token) => token === TURNSTILE_TEST_TOKEN };
}

/** The real check against Cloudflare; the secret comes from `.env` (`TURNSTILE_SECRET`). */
export function cloudflareTurnstile({
  secret,
  fetch = globalThis.fetch,
}: {
  secret: string;
  fetch?: typeof globalThis.fetch;
}): TurnstileVerifier {
  if (!secret) throw new Error('Turnstile needs a secret key.');
  return {
    async verify(token, ip) {
      if (!token) return false;
      try {
        const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          body: new URLSearchParams({ secret, response: token, remoteip: ip }),
        });
        const answer = (await response.json()) as { success?: boolean };
        return answer.success === true;
      } catch {
        return false;
      }
    },
  };
}
