import { describe, it, expect, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';
import {
  validateSubmission,
  createPaymentLink,
  onRequestPost as orderPost,
  onRequestGet as orderGet,
} from '../functions/api/featured-order.js';
import {
  verifyRazorpaySignature,
  onRequestPost as webhookPost,
  onRequestGet as webhookGet,
} from '../functions/api/razorpay-webhook.js';

// Minimal D1 stand-in covering the statements the two endpoints issue.
function makeDb() {
  const state = { payments: new Set(), orders: new Map(), paymentsRows: [] };
  let lastSelect = null;
  async function apply(q, args) {
    if (/CREATE TABLE IF NOT EXISTS featured_orders/.test(q)) return { meta: { changes: 0 } };
    if (/INSERT INTO featured_orders/.test(q)) {
      state.orders.set(args[0], {
        order_ref: args[0], provider: args[1], amount: args[2], currency: args[3],
        status: 'created', job: args[4], provider_link_id: args[5], provider_url: args[6],
      });
      return { meta: { changes: 1 } };
    }
    if (/INSERT INTO featured_payments/.test(q)) {
      if (state.payments.has(args[0])) return { meta: { changes: 0 } };
      state.payments.add(args[0]);
      state.paymentsRows.push(args);
      return { meta: { changes: 1 } };
    }
    if (/SELECT .* FROM featured_orders WHERE order_ref/.test(q)) {
      lastSelect = state.orders.get(args[0]) || null;
      return lastSelect;
    }
    if (/UPDATE featured_orders SET status = 'paid'/.test(q)) {
      const o = state.orders.get(args[0]);
      if (o && o.status !== 'paid') { o.status = 'paid'; return { meta: { changes: 1 } }; }
      return { meta: { changes: 0 } };
    }
    throw new Error('unmocked sql: ' + q.slice(0, 60));
  }
  const db = {
    prepare(sql) {
      const stmt = { args: [] };
      const exec = async () => apply(sql, stmt.args);
      stmt.bind = (...args) => { stmt.args = args; return { run: exec, first: async () => { const r = await apply(sql, stmt.args); return r && r.order_ref !== undefined ? r : lastSelect; } }; };
      stmt.run = exec;
      stmt.first = async () => { const r = await apply(sql, stmt.args); return (r && r.order_ref !== undefined) ? r : lastSelect; };
      return stmt;
    },
    _state: state,
  };
  return db;
}

const req = (url, body, headers = {}) => new Request(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

const GOOD_JOB = {
  company: 'Acme AI', title: 'Staff Engineer', url: 'https://jobs.acme.ai/roles/123',
  mode: 'Remote', email: 'hiring@acme.ai',
};

afterEach(() => { globalThis.fetch = realFetch; });
const realFetch = globalThis.fetch;

describe('featured-order: server-owned validation and price', () => {
  it('accepts a valid submission and ignores any client-sent amount', () => {
    const ok = validateSubmission({ ...GOOD_JOB, amount: 1, currency: 'INR', orderRef: 'spoof' });
    expect(ok.error).toBeUndefined();
    expect(ok.job.company).toBe('Acme AI');
    expect(ok.job.amount).toBeUndefined();
    expect(validateSubmission({ company: '', title: 'x', url: 'https://a.com', mode: 'Remote' }).error).toBe('missing_company');
    expect(validateSubmission({ company: 'A', title: 'x', url: 'notaurl', mode: 'Remote' }).error).toBe('invalid_url');
    expect(validateSubmission({ company: 'A', title: 'x', url: 'https://a.com', mode: 'Maybe' }).error).toBe('invalid_mode');
    expect(validateSubmission({ company: 'A', title: 'x', url: 'https://a.com', mode: 'Remote', email: 'nope' }).error).toBe('invalid_email');
  });

  it('fails closed without Razorpay keys: 503, no provider call, no order row', async () => {
    const db = makeDb();
    let called = 0;
    globalThis.fetch = async () => { called += 1; return { ok: true, json: async () => ({}) }; };
    const res = await orderPost({ request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB), env: { JOB_ALERTS_DB: db } });
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('checkout_disabled');
    expect(called).toBe(0);
    expect(db._state.orders.size).toBe(0);
  });

  it('creates a payment link with the frozen USD 49 amount and records the order', async () => {
    const db = makeDb();
    let sent = null;
    globalThis.fetch = async (url, init) => {
      sent = { url, init };
      return { ok: true, status: 200, json: async () => ({ id: 'plink_test1', short_url: 'https://rzp.io/i/test1' }) };
    };
    const env = { RAZORPAY_KEY_ID: 'key_test', RAZORPAY_KEY_SECRET: 'secret_test', JOB_ALERTS_DB: db };
    const res = await orderPost({ request: req('https://agent-jobs.pages.dev/api/featured-order', { ...GOOD_JOB, amount: 1 }), env });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.checkoutUrl).toBe('https://rzp.io/i/test1');
    expect(body.amount).toBe(4900);
    expect(body.currency).toBe('USD');
    const parsed = JSON.parse(sent.init.body);
    expect(parsed.amount).toBe(4900);
    expect(parsed.currency).toBe('USD');
    expect(parsed.accept_partial).toBe(false);
    expect(parsed.notify).toEqual({ sms: false, email: false });
    expect(parsed.reminder_enable).toBe(false);
    expect(parsed.reference_id).toBe(body.orderRef);
    expect(parsed.notes.order_ref).toBe(body.orderRef);
    expect(sent.init.headers.Authorization.startsWith('Basic ')).toBe(true);
    const row = db._state.orders.get(body.orderRef);
    expect(row.amount).toBe('4900');
    expect(row.currency).toBe('USD');
    expect(row.status).toBe('created');
  });

  it('returns provider_unavailable without writing anything when Razorpay fails', async () => {
    const db = makeDb();
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    const res = await orderPost({
      request: req('https://agent-jobs.pages.dev/api/featured-order', GOOD_JOB),
      env: { RAZORPAY_KEY_ID: 'k', RAZORPAY_KEY_SECRET: 's', JOB_ALERTS_DB: db },
    });
    expect(res.status).toBe(502);
    expect(db._state.orders.size).toBe(0);
  });

  it('rejects malformed payloads and GET requests', async () => {
    expect((await orderPost({ request: req('https://x.dev/api/featured-order', 'not json'), env: {} })).status).toBe(400);
    expect((await orderGet()).status).toBe(405);
  });
});

describe('razorpay-webhook: signature, semantics, idempotency', () => {
  const SECRET = 'whsec_test_secret';

  function signed(payload, secret = SECRET) {
    const raw = JSON.stringify(payload);
    const sig = createHmac('sha256', secret).update(raw).digest('hex');
    return { raw, headers: { 'x-razorpay-signature': sig } };
  }

  function linkEvent(overrides = {}) {
    return {
      event: 'payment_link.paid',
      payload: {
        payment_link: {
          entity: {
            id: 'plink_test1', status: 'paid', amount: 4900, currency: 'USD',
            reference_id: 'ref-1', notes: { order_ref: 'ref-1' },
            customer: { email: 'hiring@acme.ai' },
            payments: [{ id: 'pay_test1', status: 'captured' }],
            ...overrides,
          },
        },
      },
    };
  }

  it('verifies HMAC-SHA256 hex signatures and rejects bad ones', async () => {
    const { raw, headers } = signed(linkEvent());
    expect(await verifyRazorpaySignature(raw, headers['x-razorpay-signature'], SECRET)).toBe(true);
    expect(await verifyRazorpaySignature(raw, 'deadbeef', SECRET)).toBe(false);
    expect(await verifyRazorpaySignature(raw, '', SECRET)).toBe(false);
    expect(await verifyRazorpaySignature(raw, headers['x-razorpay-signature'], 'wrong')).toBe(false);
    expect(await verifyRazorpaySignature(raw, null, SECRET)).toBe(false);
  });

  it('fails closed without the webhook secret and blocks bad signatures', async () => {
    const { raw, headers } = signed(linkEvent());
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env: {} })).status).toBe(503);
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, { 'x-razorpay-signature': '00' }), env: { RAZORPAY_WEBHOOK_SECRET: SECRET } })).status).toBe(401);
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', '{oops', { 'x-razorpay-signature': createHmac('sha256', SECRET).update('{oops').digest('hex') }), env: { RAZORPAY_WEBHOOK_SECRET: SECRET } })).status).toBe(400);
    expect((await webhookGet()).status).toBe(405);
  });

  it('ignores other events and rejects mismatches without recording anything', async () => {
    const db = makeDb();
    const env = { RAZORPAY_WEBHOOK_SECRET: SECRET, JOB_ALERTS_DB: db };
    const other = signed({ event: 'payment.captured', payload: {} });
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', other.raw, other.headers), env })).status).toBe(200);
    for (const [patch, code] of [
      [{ amount: 4901 }, 'amount_mismatch'],
      [{ currency: 'INR' }, 'currency_mismatch'],
      [{ status: 'partially_paid' }, 'unexpected_status'],
      [{ payments: [{ id: 'pay_x', status: 'created' }] }, 'payment_not_captured'],
      [{ notes: {}, reference_id: '' }, 'missing_order_ref'],
      [{ reference_id: 'ref-unknown', notes: { order_ref: 'ref-unknown' } }, 'unknown_order'],
    ]) {
      const e = signed(linkEvent(patch));
      const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e.raw, e.headers), env });
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe(code);
    }
    // also rejects when the recorded order itself disagrees
    db._state.orders.set('ref-1', { order_ref: 'ref-1', provider: 'dodo', amount: '4900', currency: 'USD', status: 'created' });
    const e1 = signed(linkEvent());
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e1.raw, e1.headers), env })).status).toBe(400);
    db._state.orders.set('ref-1', { order_ref: 'ref-1', provider: 'razorpay', amount: '9900', currency: 'USD', status: 'created' });
    const e2 = signed(linkEvent());
    expect((await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', e2.raw, e2.headers), env })).status).toBe(400);
    expect(db._state.payments.size).toBe(0);
  });

  it('records a genuine paid link once, then replays idempotently', async () => {
    const db = makeDb();
    db._state.orders.set('ref-1', { order_ref: 'ref-1', provider: 'razorpay', amount: '4900', currency: 'USD', status: 'created' });
    const env = { RAZORPAY_WEBHOOK_SECRET: SECRET, JOB_ALERTS_DB: db };
    const { raw, headers } = signed(linkEvent());
    const res = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env });
    expect(res.status).toBe(200);
    expect((await res.json()).recorded).toBe('pay_test1');
    expect(db._state.orders.get('ref-1').status).toBe('paid');
    expect(db._state.payments.size).toBe(1);
    const replay = await webhookPost({ request: req('https://x.dev/api/razorpay-webhook', raw, headers), env });
    expect(replay.status).toBe(200);
    expect((await replay.json()).idempotent).toBe(true);
    expect(db._state.payments.size).toBe(1);
  });
});
