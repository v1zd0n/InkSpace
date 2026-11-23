import Stripe from 'stripe';
import { z } from 'zod';

export interface Commerce {
  stripe: Stripe;
  webhookSecret: string;
  accessSecret: string;
  runtimeUrl: string;
}

export function configureCommerce(env: NodeJS.ProcessEnv, runtimeUrl: string): Commerce | null {
  const {
    STRIPE_SECRET_KEY: key,
    STRIPE_CONNECT_WEBHOOK_SECRET: webhook,
    SHOP_ACCESS_SECRET: access,
  } = env;
  if (!key || !webhook || !access || access.length < 32) return null;
  const kind = /^(?:sk|rk)_(test|live)_/.exec(key)?.[1];
  if (!kind || !webhook.startsWith('whsec_'))
    throw new Error('Invalid Stripe commerce credentials');
  const origin = z.url({ protocol: /^https?$/ }).parse(runtimeUrl);
  if (kind === 'live' && (!origin.startsWith('https://') || env.STRIPE_LIVE_ENABLED !== '1')) {
    throw new Error('Live commerce requires an HTTPS runtime and STRIPE_LIVE_ENABLED=1');
  }
  return {
    stripe: new Stripe(key, { maxNetworkRetries: 2, timeout: 15_000 }),
    webhookSecret: webhook,
    accessSecret: access,
    runtimeUrl: origin.replace(/\/+$/, ''),
  };
}
