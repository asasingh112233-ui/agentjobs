import { describe, it, expect, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  validateSubmission,
  checkCheckoutConfig,
  ipBucket,
  onRequestPost as orderPost,
  onRequestGet as orderGet,
} from '../functions/api/featured-order.js';
import {
  verifyRazorpaySignature,
  onRequestPost as webhookPost,
  onRequestGet as webhookGet,
} from '../functions/api/razorpay-webhook.js';

const SECRET = 'whsec_test_secret';
const ORDER_ENV = { RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_key', RAZORPAY_KEY_SECRET: 'secret_test' };
const WEBHOOK_ENV = { RAZORPAY_MODE: 'test', RAZORPAY_WEBHOOK_SECRET: SECRET };

const req = (url, body, headers = {}) => new Request(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

const GOOD_JOB = {
  company: 'Acme AI', title: 'Staff Engineer', url: 'https://jobs.acme.ai/roles/123',
  mode: 'Remote', email: 'hiring@acme.ai',
};

// Official Razorpay payment_link.paid payload shape: payment_link, order and
// payment entities. Note there is NO payments[] array on the link entity.
function officialPaidEvent(overrides = {}) {
  const link = {
    id: 'plink_test1', status: 'paid', amount: 4900, amount_paid: 4900, currency: 'USD',
    reference_id: 'ref-1', notes: { order_ref: 'ref-1' }, customer: { email: 'hiring@acme.ai' },
  };
  const payment = {
    id: 'pay_test1', status: 'captured', amount: 4900, currency: 'USD',
    order_id: 'order_test1', email: 'hiring@acme.ai', created_at: 1767196800,
  };
  const order = { id: 'order_test1', amount: 4900, amount_paid: 4900, currency: 'USD' };
  return {
    event: 'payment_link.paid',
    payload: { payment_link: { entity: { ...link, ...overrides.link } }, payment: { entity: { ...payment, ...overrides.payment } }, order: { entity: order } },
  };
}

function makeDb() {
  const state = { payments: new Map(), orders: new Map() };
  async function apply(q, args) {
    if (/CREATE TABLE IF NOT EXISTS featured_orders/.test(q)) return null;
    if (/CREATE TABLE IF NOT EXISTS featured_payments/.test(q)) return null;
    if (/ALTER TABLE featured_orders ADD COLUMN/.test(q)) return null;
    if (/UPDATE featured_orders SET client_ip = ''/.test(q)) {
      let n = 0;
      for (const [, o] of state.orders) {
        if (o.status === 'created' && String(o.created_at) < args[0]) { o.client_ip = ''; n += 1; }
      }
      return { meta: { changes: n } };
    }
    if (/UPDATE featured_orders SET status = \?2 WHERE order_ref = \?1 AND status = 'created'/.test(q)) {
      const [orderRef, closedStatus] = args;
      const o = state.orders.get(orderRef);
      if (o && o.status === 'created') { o.status = closedStatus; return { meta: { changes: 1 } }; }
      return { meta: { changes: 0 } };
    }
    if (/SELECT status FROM featured_orders WHERE order_ref/.test(q)) {
      const o = state.orders.get(args[0]);
      return o ? { status: o.status } : null;
    }
    if (/INSERT INTO featured_orders/.test(q)) {
      state.orders.set(args[0], {
        order_ref: args[0], provider: args[1], mode: args[2], amount: args[3], currency: args[4],
        status: 'created', job: args[5], provider_link_id: args[6], provider_order_id: args[7],
        provider_url: args[8], client_ip: args[9], created_at: new Date().toISOString(),
      });
      return { meta: { changes: 1 } };
    }
    if (/SELECT COUNT\(\*\) AS n FROM featured_orders/.test(q)) {
      let n = 0;
      for (const o of state.orders.values()) {
        if (String(o.created_at) >= args[0]) {
          if (args.length > 1) { if (o.client_ip === args[1]) n += 1; } else n += 1;
        }
      }
      return { n };
    }
    if (/SELECT order_ref, provider, mode/.test(q)) return state.orders.get(args[0]) || null;
    if (/SELECT metadata FROM featured_payments/.test(q)) {
      const m = state.payments.get(args[0]);
      return m ? { metadata: m.metadata } : null;
    }
    if (/INSERT INTO featured_payments/.test(q)) {
      if (state.payments.has(args[0])) return { meta: { changes: 0 } };
      state.payments.set(args[0], { args, metadata: args[4] });
      return { meta: { changes: 1 } };
    }
    if (/UPDATE featured_orders SET status = 'paid'/.test(q)) {
      // Mirror the SQL's guard: the update is refused when an existing
      // payment row for this payment id carries a different order ref, mode
      // or link id. args: [orderRef, occurredAt, providerOrderId, paymentId,
      // metaOrderRef, metaMode, metaLinkId].
      const [orderRef, occurredAt, providerOrderId, paymentId, metaRef, metaMode, metaLink] = args;
      const p = state.payments.get(paymentId);
      if (p) {
        let m = {};
        try { m = JSON.parse(p.metadata || '{}') || {}; } catch { m = {}; }
        if (String(m.order_ref || '') !== metaRef
          || String(m.mode || '') !== metaMode
          || String(m.link_id || '') !== metaLink) return { meta: { changes: 0 } };
      }
      const o = state.orders.get(orderRef);
      if (o && o.status !== 'paid') {
        o.status = 'paid';
        if (occurredAt) o.paid_at = occurredAt;
        if (providerOrderId && !o.provider_order_id) o.provider_order_id = providerOrderId;
        return { meta: { changes: 1 } };
      }
      return { meta: { changes: 0 } };
    }
    throw new Error('unmocked sql: ' + String(q).slice(0, 60));
  }
  const db = {
    prepare(sql) {
      const stmt = { args: [] };
      const exec = async () => apply(sql, stmt.args);
      const first = async () => {
        const r = await apply(sql, stmt.args);
        return r && r.order_ref !== undefined ? r : (r || null);
      };
      stmt.bind = (...args) => { stmt.args = args; return { run: exec, first }; };
      stmt.run = exec;
      stmt.first = first;
      return stmt;
    },
    _state: state,
    async batch(stmts) {
      const out = [];
      for (const st of stmts) out.push(await st.run());
      return out;
    },
  };
  return db;
}

afterEach(() => { globalThis.fetch = realFetch; });
const realFetch = globalThis.fetch;

describe('featured-order: mode gates, validation, frozen price', () => {
  it('explicit mode + matching key prefix is required', () => {
    expect(checkCheckoutConfig({})).toBe('checkout_disabled');
    expect(checkCheckoutConfig({ RAZORPAY_KEY_ID: 'rzp_test_k', RAZORPAY_KEY_SECRET: 's' })).toBe('checkout_disabled');
    expect(checkCheckoutConfig({ RAZORPAY_MODE: 'test' })).toBe('checkout_disabled');
    expect(checkCheckoutConfig({ RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_live_k', RAZORPAY_KEY_SECRET: 's' })).toBe('config_mismatch');
    expect(checkCheckoutConfig({ RAZORPAY_MODE: 'live', RAZORPAY_KEY_ID: 'rzp_test_k', RAZORPAY_KEY_SECRET: 's' })).toBe('config_mismatch');
    expect(checkCheckoutConfig({ RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_k', RAZORPAY_KEY_SECRET: 's' })).toBe('');
  });

  it('fails closed without a configured mode even when keys exist', async () => {
    const db = makeDb();
    let called = 0;
    globalThis.fetch = async () => { called += 1; return { ok: true, json: async () => ({}) }; };
    const res = await orderPost({ request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB), env: { RAZORPAY_KEY_ID: 'rzp_test_k', RAZORPAY_KEY_SECRET: 's', JOB_ALERTS_DB: db } });
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('checkout_disabled');
    expect(called).toBe(0);
    expect(db._state.orders.size).toBe(0);
  });

  it('rejects a mode/key mismatch (no production data from test credentials)', async () => {
    const db = makeDb();
    const res = await orderPost({
      request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB),
      env: { RAZORPAY_MODE: 'live', RAZORPAY_KEY_ID: 'rzp_test_k', RAZORPAY_KEY_SECRET: 's', JOB_ALERTS_DB: db },
    });
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('config_mismatch');
    expect(db._state.orders.size).toBe(0);
  });

  it('accepts a valid submission and ignores any client-sent amount', () => {
    const ok = validateSubmission({ ...GOOD_JOB, amount: 1, currency: 'INR', orderRef: 'spoof' });
    expect(ok.error).toBeUndefined();
    expect(ok.job.amount).toBeUndefined();
    expect(validateSubmission({ company: '', title: 'x', url: 'https://a.com', mode: 'Remote' }).error).toBe('missing_company');
    expect(validateSubmission({ company: 'A', title: 'x', url: 'notaurl', mode: 'Remote' }).error).toBe('invalid_url');
    expect(validateSubmission({ company: 'A', title: 'x', url: 'https://a.com', mode: 'Maybe' }).error).toBe('invalid_mode');
    expect(validateSubmission({ company: 'A', title: 'x', url: 'https://a.com', mode: 'Remote', email: 'nope' }).error).toBe('invalid_email');
  });

  it('rate-limits order creation per keyed IP bucket and globally, storing no raw IP', async () => {
    const db = makeDb();
    const bucket = await ipBucket('1.2.3.4', 'secret_test');
    expect(bucket).toMatch(/^[0-9a-f]{24}$/);
    expect(bucket).not.toBe('1.2.3.4');
    for (let i = 0; i < 5; i += 1) {
      db._state.orders.set('old-' + i, { order_ref: 'old-' + i, client_ip: bucket, created_at: new Date().toISOString() });
    }
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ id: 'plink_x', short_url: 'https://rzp.io/i/x' }) });
    const res = await orderPost({
      request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB, { 'cf-connecting-ip': '1.2.3.4' }),
      env: { ...ORDER_ENV, JOB_ALERTS_DB: db },
    });
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe('rate_limited');
    for (let i = 0; i < 30; i += 1) {
      db._state.orders.set('g-' + i, { order_ref: 'g-' + i, client_ip: 'other', created_at: new Date().toISOString() });
    }
    const res2 = await orderPost({
      request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB, { 'cf-connecting-ip': '9.9.9.9' }),
      env: { ...ORDER_ENV, JOB_ALERTS_DB: db },
    });
    expect(res2.status).toBe(429);
  });

  it('creates a payment link with the frozen USD 49 amount and records the order', async () => {
    const db = makeDb();
    let sent = null;
    globalThis.fetch = async (url, init) => {
      sent = { url, init };
      return { ok: true, status: 200, json: async () => ({ id: 'plink_test1', short_url: 'https://rzp.io/i/test1' }) };
    };
    const res = await orderPost({
      request: req('https://agent-jobs.pages.dev/api/featured-order', { ...GOOD_JOB, amount: 1 }, { 'cf-connecting-ip': '5.6.7.8' }),
      env: { ...ORDER_ENV, JOB_ALERTS_DB: db },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.checkoutUrl).toBe('https://rzp.io/i/test1');
    expect(body.amount).toBe(4900);
    expect(body.currency).toBe('USD');
    expect(body.mode).toBe('test');
    const parsed = JSON.parse(sent.init.body);
    expect(parsed.amount).toBe(4900);
    expect(parsed.currency).toBe('USD');
    expect(parsed.accept_partial).toBe(false);
    expect(parsed.notify).toEqual({ sms: false, email: false });
    expect(parsed.reminder_enable).toBe(false);
    expect(parsed.reference_id).toBe(body.orderRef);
    expect(parsed.notes.order_ref).toBe(body.orderRef);
    // The link itself expires 24h after creation (aligned with the /post
    // checkout marker), so a stale link can never outlive its order context.
    expect(parsed.expire_by).toBeGreaterThan(Math.floor(Date.now() / 1000) + 86000);
    expect(parsed.expire_by).toBeLessThan(Math.floor(Date.now() / 1000) + 86800);
    expect(sent.init.headers.Authorization.startsWith('Basic ')).toBe(true);
    const row = db._state.orders.get(body.orderRef);
    expect(row.amount).toBe('4900');
    expect(row.currency).toBe('USD');
    expect(row.mode).toBe('test');
    expect(row.provider_link_id).toBe('plink_test1');
    expect(row.status).toBe('created');
    // Privacy: the client IP is never stored, only a keyed hash bucket.
    expect(row.client_ip).toMatch(/^[0-9a-f]{24}$/);
    expect(row.client_ip).not.toBe('5.6.7.8');
  });

  it('caps order creation before the provider call', async () => {
    const db = makeDb();
    const bucket = await ipBucket('1.2.3.4', 'secret_test');
    for (let i = 0; i < 5; i += 1) {
      db._state.orders.set('cap-' + i, { order_ref: 'cap-' + i, client_ip: bucket, created_at: new Date().toISOString() });
    }
    let called = 0;
    globalThis.fetch = async () => { called += 1; return { ok: true, json: async () => ({ id: 'plink_x', short_url: 'https://rzp.io/i/x' }) }; };
    const res = await orderPost({
      request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB, { 'cf-connecting-ip': '1.2.3.4' }),
      env: { ...ORDER_ENV, JOB_ALERTS_DB: db },
    });
    expect(res.status).toBe(429);
    expect(called).toBe(0);
  });

  it('returns provider_unavailable without writing anything when Razorpay fails', async () => {
    const db = makeDb();
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    const res = await orderPost({ request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB), env: { ...ORDER_ENV, JOB_ALERTS_DB: db } });
    expect(res.status).toBe(502);
    expect(db._state.orders.size).toBe(0);
  });

  it('rejects malformed payloads; the status endpoint rejects a missing ref', async () => {
    expect((await orderPost({ request: req('https://x.dev/api/featured-order', 'not json'), env: ORDER_ENV })).status).toBe(400);
    expect((await orderGet({ request: new Request('https://x.dev/api/featured-order'), env: { JOB_ALERTS_DB: makeDb() } })).status).toBe(400);
    expect((await webhookGet()).status).toBe(405);
  });
});

describe('featured-order status endpoint: minimal, secret-ref only, no private fields', () => {
  const REF = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
  function getRequest(ref) {
    return { request: new Request('https://x.dev/api/featured-order?ref=' + encodeURIComponent(ref)), env: { JOB_ALERTS_DB: makeDb() } };
  }

  it('answers a known ref with pending/paid only', async () => {
    const db = makeDb();
    db._state.orders.set(REF, { order_ref: REF, status: 'created', job: '{"company":"Acme"}', email: 'hiring@acme.ai', provider_url: 'https://rzp.io/i/x' });
    const res = await orderGet({ request: getRequest(REF).request, env: { JOB_ALERTS_DB: db } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ orderRef: REF, status: 'pending' });
    db._state.orders.set(REF, { ...db._state.orders.get(REF), status: 'paid' });
    const res2 = await orderGet({ request: getRequest(REF).request, env: { JOB_ALERTS_DB: db } });
    expect(await res2.json()).toEqual({ orderRef: REF, status: 'paid' });
  });

  it('rejects an invalid ref and answers 404 for an unknown one', async () => {
    expect((await orderGet({ request: getRequest('not-a-uuid').request, env: { JOB_ALERTS_DB: makeDb() } })).status).toBe(400);
    expect((await orderGet({ request: getRequest(REF).request, env: { JOB_ALERTS_DB: makeDb() } })).status).toBe(404);
  });
});

describe('razorpay-webhook: signature, official payload semantics, idempotency', () => {
  function signed(payload, secret = SECRET) {
    const raw = JSON.stringify(payload);
    const sig = createHmac('sha256', secret).update(raw).digest('hex');
    return { raw, headers: { 'x-razorpay-signature': sig } };
  }

  function seedOrder(db, patch = {}) {
    db._state.orders.set('ref-1', {
      order_ref: 'ref-1', provider: 'razorpay', mode: 'test', amount: '4900', currency: 'USD',
      status: 'created', provider_link_id: 'plink_test1', provider_order_id: '', ...patch,
    });
  }

  it('verifies HMAC-SHA256 hex signatures and rejects bad ones', async () => {
    const { raw, headers } = signed(officialPaidEvent());
    expect(await verifyRazorpaySignature(raw, headers['x-razorpay-signature'], SECRET)).toBe(true);
    expect(await verifyRazorpaySignature(raw, 'deadbeef', SECRET)).toBe(false);
    expect(await verifyRazorpaySignature(raw, '', SECRET)).toBe(false);
    expect(await verifyRazorpaySignature(raw, headers['x-razorpay-signature'], 'wrong')).toBe(false);
    expect(await verifyRazorpaySignature(raw, null, SECRET)).toBe(false);
  });

  it('fails closed without secret or mode, and blocks bad signatures', async () => {
    const { raw, headers } = signed(officialPaidEvent());
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env: {} })).status).toBe(503);
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env: { RAZORPAY_WEBHOOK_SECRET: SECRET } })).status).toBe(503);
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, { 'x-razorpay-signature': '00' }), env: WEBHOOK_ENV })).status).toBe(401);
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', '{oops', { 'x-razorpay-signature': createHmac('sha256', SECRET).update('{oops').digest('hex') }), env: WEBHOOK_ENV })).status).toBe(400);
    expect((await webhookGet()).status).toBe(405);
  });

  it('ignores other events and rejects mismatches without recording anything', async () => {
    const db = makeDb();
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const other = signed({ event: 'payment.captured', payload: {} });
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', other.raw, other.headers), env })).status).toBe(200);
    for (const [patch, code] of [
      [{ link: { amount: 4901 } }, 'amount_mismatch'],
      [{ link: { currency: 'INR' } }, 'currency_mismatch'],
      [{ link: { amount_paid: 100 } }, 'amount_mismatch'],
      [{ link: { amount_paid: undefined } }, 'amount_mismatch'],
      [{ link: { reference_id: 'ref-other' } }, 'reference_mismatch'],
      [{ link: { status: 'partially_paid' } }, 'unexpected_status'],
      [{ payment: { status: 'authorized' } }, 'payment_not_captured'],
      [{ payment: { amount: 4901 } }, 'amount_mismatch'],
      [{ payment: { id: '' } }, 'missing_payment_id'],
      [{ link: { notes: {}, reference_id: '' } }, 'missing_order_ref'],
      [{ link: { reference_id: 'ref-unknown', notes: { order_ref: 'ref-unknown' } } }, 'unknown_order'],
      [{ link: { id: 'plink_other' } }, 'order_mismatch'],
    ]) {
      seedOrder(db);
      const e = signed(officialPaidEvent(patch));
      const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe(code);
    }
    // missing payment entity entirely
    const bare = signed({ event: 'payment_link.paid', payload: { payment_link: officialPaidEvent().payload.payment_link } });
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', bare.raw, bare.headers), env })).status).toBe(400);
    // wrong provider / wrong mode on the stored order
    seedOrder(db, { provider: 'dodo' });
    const e1 = signed(officialPaidEvent());
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e1.raw, e1.headers), env })).status).toBe(400);
    seedOrder(db, { mode: 'live' });
    const e2 = signed(officialPaidEvent());
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e2.raw, e2.headers), env })).status).toBe(400);
    expect(db._state.payments.size).toBe(0);
  });

  it('records a new order_id on first sight and rejects a contradicting one', async () => {
    const db = makeDb();
    seedOrder(db);
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const fresh = signed(officialPaidEvent({ payment: { order_id: 'order_new1' } }));
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', fresh.raw, fresh.headers), env })).status).toBe(200);
    expect(db._state.orders.get('ref-1').provider_order_id).toBe('order_new1');
    // fresh order again; same link pays a SECOND time with a different order_id: reject
    db._state.orders.set('ref-1', { ...db._state.orders.get('ref-1'), status: 'created' });
    db._state.payments.clear();
    const contradictory = signed(officialPaidEvent({ payment: { order_id: 'order_CONTRADICTS' } }));
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', contradictory.raw, contradictory.headers), env });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('order_mismatch');
  });

  it('records an official-shape paid link once, marks the order paid, then replays idempotently', async () => {
    const db = makeDb();
    seedOrder(db);
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const { raw, headers } = signed(officialPaidEvent());
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env });
    expect(res.status).toBe(200);
    expect((await res.json()).recorded).toBe('pay_test1');
    const order = db._state.orders.get('ref-1');
    expect(order.status).toBe('paid');
    expect(order.provider_order_id).toBe('order_test1');
    expect(db._state.payments.size).toBe(1);
    const meta = JSON.parse(db._state.payments.get('pay_test1').metadata);
    expect(meta.provider).toBe('razorpay');
    expect(meta.mode).toBe('test');
    expect(meta.order_ref).toBe('ref-1');
    expect(meta.link_id).toBe('plink_test1');
    expect(meta.order_id).toBe('order_test1');
    const replay = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env });
    expect(replay.status).toBe(200);
    expect((await replay.json()).idempotent).toBe(true);
    expect(db._state.payments.size).toBe(1);
  });

  it('rejects the same payment id claiming a different order', async () => {
    const db = makeDb();
    seedOrder(db);
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const first = signed(officialPaidEvent());
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', first.raw, first.headers), env })).status).toBe(200);
    const row2 = {
      order_ref: 'ref-2', provider: 'razorpay', mode: 'test', amount: '4900', currency: 'USD',
      status: 'created', provider_link_id: 'plink_test2', provider_order_id: '',
    };
    db._state.orders.set('ref-2', row2);
    const stolen = officialPaidEvent();
    stolen.payload.payment_link.entity = { ...stolen.payload.payment_link.entity, id: 'plink_test2', reference_id: 'ref-2', notes: { order_ref: 'ref-2' } };
    const second = signed(stolen);
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', second.raw, second.headers), env });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('duplicate_payment_other_order');
    expect(db._state.orders.get('ref-2').status).toBe('created');
  });

  it('repairs a partial failure on the next delivery (payment recorded, order not updated)', async () => {
    const db = makeDb();
    seedOrder(db);
    // Simulate the earlier bug: the payment row was recorded but the order
    // update failed, leaving the order unpaid.
    db._state.payments.set('pay_test1', {
      args: [],
      metadata: JSON.stringify({ provider: 'razorpay', mode: 'test', order_ref: 'ref-1', link_id: 'plink_test1', order_id: 'order_test1' }),
    });
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const { raw, headers } = signed(officialPaidEvent());
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env });
    expect(res.status).toBe(200);
    expect((await res.json()).idempotent).toBe(true);
    expect(db._state.orders.get('ref-1').status).toBe('paid');
    expect(db._state.payments.size).toBe(1);
  });

  it('rejects a stored payment whose metadata names a different link or mode for the same order', async () => {
    const db = makeDb();
    seedOrder(db);
    db._state.payments.set('pay_test1', {
      args: [],
      metadata: JSON.stringify({ provider: 'razorpay', mode: 'test', order_ref: 'ref-1', link_id: 'plink_OLD', order_id: '' }),
    });
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const { raw, headers } = signed(officialPaidEvent());
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('duplicate_payment_other_order');
    expect(db._state.orders.get('ref-1').status).toBe('created');
  });

  it('creates both tables lazily before reading them, with additive column repair', () => {
    const schema = readFileSync('functions/api/_featured-schema.js', 'utf-8');
    expect(schema).toContain('CREATE TABLE IF NOT EXISTS featured_payments');
    expect(schema).toContain('CREATE TABLE IF NOT EXISTS featured_orders');
    expect(schema).toContain('ALTER TABLE featured_orders ADD COLUMN');
    const wh = readFileSync('functions/api/razorpay-webhook.js', 'utf-8');
    expect(wh).toContain('await ensureFeaturedSchema');
    expect(wh.indexOf('ensureFeaturedSchema')).toBeLessThan(wh.indexOf('SELECT metadata FROM featured_payments'));
    const fo = readFileSync('functions/api/featured-order.js', 'utf-8');
    expect(fo).toContain('await ensureFeaturedSchema');
    // No order row is ever deleted: a link Razorpay has not expired stays
    // payable, so a deleted 'created' row would orphan it. Stale rows lose
    // only their rate-limit bucket.
    expect(fo).not.toContain('DELETE FROM featured_orders');
    expect(fo).toContain("UPDATE featured_orders SET client_ip = ''");
    expect(wh).toContain('handleLinkClosed');
    expect(wh).toContain("'payment_link.expired'");
    expect(wh).toContain("'payment_link.cancelled'");
  });
});

describe('razorpay-webhook: provider-confirmed link expiry and cancellation', () => {
  function signed(payload, secret = SECRET) {
    const raw = JSON.stringify(payload);
    const sig = createHmac('sha256', secret).update(raw).digest('hex');
    return { raw, headers: { 'x-razorpay-signature': sig } };
  }
  function seedOrder(db, patch = {}) {
    db._state.orders.set('ref-1', {
      order_ref: 'ref-1', provider: 'razorpay', mode: 'test', amount: '4900', currency: 'USD',
      status: 'created', provider_link_id: 'plink_test1', provider_order_id: '', ...patch,
    });
  }
  function closedEvent(event, overrides = {}) {
    const link = {
      id: 'plink_test1', status: event === 'payment_link.expired' ? 'expired' : 'cancelled',
      amount: 4900, currency: 'USD', reference_id: 'ref-1', notes: { order_ref: 'ref-1' },
      ...overrides,
    };
    return { event, payload: { payment_link: { entity: link } } };
  }

  it('closes a created order when the provider confirms the link expired', async () => {
    const db = makeDb();
    seedOrder(db);
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const e = signed(closedEvent('payment_link.expired'));
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
    expect(res.status).toBe(200);
    expect((await res.json())).toEqual({ recorded: 'plink_test1', order: 'ref-1', status: 'expired' });
    expect(db._state.orders.get('ref-1').status).toBe('expired');
    expect(db._state.payments.size).toBe(0);
  });

  it('closes a created order on cancellation, US spelling included', async () => {
    const db = makeDb();
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    for (const ev of ['payment_link.cancelled', 'payment_link.canceled']) {
      seedOrder(db, { status: 'created' });
      const e = signed(closedEvent(ev));
      const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
      expect(res.status).toBe(200);
      expect((await res.json()).status).toBe('cancelled');
      expect(db._state.orders.get('ref-1').status).toBe('cancelled');
    }
  });

  it('never demotes a paid order, even by a late expiry delivery', async () => {
    const db = makeDb();
    seedOrder(db, { status: 'paid' });
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    const e = signed(closedEvent('payment_link.expired'));
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
    expect(res.status).toBe(200);
    expect(db._state.orders.get('ref-1').status).toBe('paid');
  });

  it('rejects closed-link events that do not match the stored order', async () => {
    const db = makeDb();
    const env = { ...WEBHOOK_ENV, JOB_ALERTS_DB: db };
    seedOrder(db);
    let e = signed(closedEvent('payment_link.expired', { id: 'plink_other' }));
    let res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
    expect(res.status).toBe(400);
    expect(db._state.orders.get('ref-1').status).toBe('created');
    e = signed(closedEvent('payment_link.expired', { reference_id: 'ref-unknown', notes: { order_ref: 'ref-unknown' } }));
    res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
    expect(res.status).toBe(400);
    seedOrder(db, { mode: 'live' });
    e = signed(closedEvent('payment_link.expired'));
    res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
    expect(res.status).toBe(400);
    e = signed(closedEvent('payment_link.expired'), 'wrong');
    res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
    expect(res.status).toBe(401);
    expect(db._state.payments.size).toBe(0);
  });

  it('stale unpaid rows keep their reference but lose only the IP bucket', async () => {
    const db = makeDb();
    const old = new Date(Date.now() - 45 * 86400000).toISOString();
    db._state.orders.set('stale-1', {
      order_ref: 'stale-1', provider: 'razorpay', mode: 'test', amount: '4900', currency: 'USD',
      status: 'created', provider_link_id: 'plink_stale', provider_order_id: '',
      client_ip: 'aabbccddeeff001122334455', created_at: old,
    });
    db._state.orders.set('fresh-1', {
      order_ref: 'fresh-1', provider: 'razorpay', mode: 'test', amount: '4900', currency: 'USD',
      status: 'created', provider_link_id: 'plink_fresh', provider_order_id: '',
      client_ip: 'aabbccddeeff001122334455', created_at: new Date().toISOString(),
    });
    db._state.orders.set('stale-paid', {
      order_ref: 'stale-paid', provider: 'razorpay', mode: 'test', amount: '4900', currency: 'USD',
      status: 'paid', provider_link_id: 'plink_paid', provider_order_id: '',
      client_ip: 'aabbccddeeff001122334455', created_at: old,
    });
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ id: 'plink_x', short_url: 'https://rzp.io/i/x' }) });
    const res = await orderPost({
      request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB, { 'cf-connecting-ip': '2.3.4.5' }),
      env: { ...ORDER_ENV, JOB_ALERTS_DB: db },
    });
    expect(res.status).toBe(200);
    // The stale unpaid row survived with its reference; only its bucket is gone.
    expect(db._state.orders.has('stale-1')).toBe(true);
    expect(db._state.orders.get('stale-1').provider_link_id).toBe('plink_stale');
    expect(db._state.orders.get('stale-1').client_ip).toBe('');
    expect(db._state.orders.get('fresh-1').client_ip).not.toBe('');
    expect(db._state.orders.get('stale-paid').client_ip).toBe('aabbccddeeff001122334455');
  });
});

describe('/post client: provider allowlist and no-second-payment guard', () => {
  const src = readFileSync('public/post-form.js', 'utf-8');

  it("opens only Razorpay's own hosted checkout domains", () => {
    expect(src).toContain('isProviderCheckoutUrl(dest)');
    expect(src).toContain('isProviderCheckoutUrl(marker.checkoutUrl)');
    const m = src.match(/PROVIDER_HOSTS = (\/.+?\/[a-z]*);/);
    expect(m).toBeTruthy();
    const hosts = new RegExp(m[1].slice(1, m[1].lastIndexOf('/')), 'i');
    expect(hosts.test('rzp.io')).toBe(true);
    expect(hosts.test('checkout.razorpay.com')).toBe(true);
    expect(hosts.test('api.razorpay.com')).toBe(true);
    expect(hosts.test('evil.example.com')).toBe(false);
    expect(hosts.test('razorpay.com.evil.io')).toBe(false);
  });

  it('binds the order marker to the exact draft and never auto-redirects on return', () => {
    expect(src).toContain("var ORDER_KEY = 'aj-featured-order';");
    expect(src).toContain('function draftFingerprint(d)');
    expect(src).toContain('m.fp === fp');
    expect(src).toContain('saveOrderMarker(fp,');
    expect(src).toContain('86400000');
    // Returning to the page never auto-navigates to the charge page: the
    // submit path shows the order's verified status with a resume link.
    expect(src).not.toContain('Reopening your existing Featured checkout');
    expect(src).not.toContain('window.location.assign(marker.checkoutUrl)');
    expect(src).toContain('checkPendingOrder();');
    expect(src).toContain('Resume secure checkout');
    expect(src).toContain('awaiting payment verification');
    expect(src).toContain('isProviderCheckoutUrl(marker.checkoutUrl)');
  });

  it('dedupes in-flight order creation and shows only verified status', () => {
    expect(src).toContain('var orderInFlight = false;');
    expect(src).toContain('if (orderInFlight) return;');
    expect(src).toContain('orderInFlight = true;');
    expect(src).toContain("fetch('/api/featured-order?ref='");
    expect(src).toContain("data.status === 'paid'");
    expect(src).toContain('Payment received for order');
    expect(src).not.toContain("status('paid')");
  });

  it('states the disabled-checkout truthfully while checkout is off', () => {
    expect(src).toContain('Online checkout is currently unavailable, so the draft requests Featured placement by email as an enquiry.');
    expect(readFileSync('app/(static)/post/page.js', 'utf-8')).toContain('Online checkout is currently unavailable. You may send an enquiry about a featured listing; we will confirm availability before asking for payment. Standard listings remain free.');
  });
});
