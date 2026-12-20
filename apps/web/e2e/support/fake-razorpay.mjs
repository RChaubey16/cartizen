/**
 * Loaded into the API under test: answers its calls to Razorpay, so the tests need neither
 * an account nor the internet. Webhooks stay real and must be signed.
 */
import { randomBytes } from 'node:crypto';

const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== 'api.razorpay.com') return realFetch(input, init);
  const kind = url.pathname.endsWith('/refund') ? 'rfnd' : 'order';
  return Response.json({ id: `${kind}_${randomBytes(7).toString('hex')}` });
};
