import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { handler } from '../src/server.js';

function mockRequest(method, path, body = null, headers = {}) {
  const stream = new Readable({
    read() {
      if (body) {
        this.push(JSON.stringify(body));
      }
      this.push(null);
    }
  });
  stream.method = method;
  stream.url = path;
  stream.headers = { host: 'localhost:3000', ...headers };
  return stream;
}

function mockResponse() {
  let statusCode = 200;
  let headers = {};
  let body = '';
  return {
    writeHead(status, hdrs) {
      statusCode = status;
      headers = hdrs;
    },
    end(chunk) {
      if (chunk) body += chunk;
    },
    get result() {
      return {
        status: statusCode,
        headers,
        data: body ? JSON.parse(body) : null
      };
    }
  };
}

test('Layer 1 Auth: Owner bhuvanjakkula@gmail.com is always accessible', async () => {
  const req = mockRequest('POST', '/v1/auth/signin', {
    email: 'bhuvanjakkula@gmail.com',
    password: 'any-password-works-for-owner'
  });
  const res = mockResponse();
  await handler(req, res);

  assert.equal(res.result.status, 200);
  assert.equal(res.result.data.success, true);
  assert.equal(res.result.data.user.email, 'bhuvanjakkula@gmail.com');
  assert.equal(res.result.data.user.isOwner, true);
  assert.equal(res.result.data.user.role, 'OWNER');
  assert.ok(res.result.data.token);
});

test('Layer 1 Auth: Sign Up with Professional Individual ($299/mo)', async () => {
  const req = mockRequest('POST', '/v1/auth/signup', {
    name: 'Sarah Connor',
    email: 'sarah@skynet-cap.com',
    mobile: '+1 555-432-1098',
    password: 'securePass123!',
    plan: 'PRO_INDIVIDUAL'
  });
  const res = mockResponse();
  await handler(req, res);

  assert.equal(res.result.status, 201);
  assert.equal(res.result.data.user.email, 'sarah@skynet-cap.com');
  assert.equal(res.result.data.user.plan, 'PRO_INDIVIDUAL');
  assert.equal(res.result.data.user.planPriceUSD, 299);
});

test('Layer 1 Auth: Sign Up with Institutional Firm ($999/mo)', async () => {
  const req = mockRequest('POST', '/v1/auth/signup', {
    name: 'Apex Securities LLC',
    email: 'desk@apexsec.com',
    mobile: '+1 212-987-6543',
    password: 'firmPassword456#',
    plan: 'FIRM'
  });
  const res = mockResponse();
  await handler(req, res);

  assert.equal(res.result.status, 201);
  assert.equal(res.result.data.user.email, 'desk@apexsec.com');
  assert.equal(res.result.data.user.plan, 'FIRM');
  assert.equal(res.result.data.user.planPriceUSD, 999);
});

test('Layer 2 Pricing Models: Subscribe to Professional Individual ($299/mo) and Firm ($999/mo)', async () => {
  // Pro Individual
  const req1 = mockRequest('POST', '/v1/billing/subscribe', {
    email: 'sarah@skynet-cap.com',
    plan: 'PRO_INDIVIDUAL'
  });
  const res1 = mockResponse();
  await handler(req1, res1);

  assert.equal(res1.result.status, 200);
  assert.equal(res1.result.data.plan, 'PRO_INDIVIDUAL');
  assert.equal(res1.result.data.planPriceUSD, 299);

  // Upgrade to Firm
  const req2 = mockRequest('POST', '/v1/billing/subscribe', {
    email: 'sarah@skynet-cap.com',
    plan: 'FIRM'
  });
  const res2 = mockResponse();
  await handler(req2, res2);

  assert.equal(res2.result.status, 200);
  assert.equal(res2.result.data.plan, 'FIRM');
  assert.equal(res2.result.data.planPriceUSD, 999);

  // Upgrade to Enterprise ($9,000/mo)
  const req3 = mockRequest('POST', '/v1/billing/subscribe', {
    email: 'sarah@skynet-cap.com',
    plan: 'ENTERPRISE'
  });
  const res3 = mockResponse();
  await handler(req3, res3);

  assert.equal(res3.result.status, 200);
  assert.equal(res3.result.data.plan, 'ENTERPRISE');
  assert.equal(res3.result.data.planPriceUSD, 9000);
});

test('Layer 1 Auth: Sign Up with Enterprise ($9,000/mo)', async () => {
  const req = mockRequest('POST', '/v1/auth/signup', {
    name: 'Sovereign Wealth Desk',
    email: 'treasury@sovereign.gov',
    mobile: '+1 202-555-0199',
    password: 'sovereignPass9000!',
    plan: 'ENTERPRISE'
  });
  const res = mockResponse();
  await handler(req, res);

  assert.equal(res.result.status, 201);
  assert.equal(res.result.data.user.email, 'treasury@sovereign.gov');
  assert.equal(res.result.data.user.plan, 'ENTERPRISE');
  assert.equal(res.result.data.user.planPriceUSD, 9000);
});

test('Layer 3 Customer Support & Enquiry: Dispatches to contact@apolloaiglobalcompany.com', async () => {
  const req = mockRequest('POST', '/v1/support/enquiry', {
    name: 'John Doe',
    email: 'john@institutional.com',
    mobile: '+1 555-888-9999',
    subject: 'Institutional Plan ($999/mo) Onboarding',
    message: 'We want to onboard 15 trader seats and connect our proprietary OMS via FIX.'
  });
  const res = mockResponse();
  await handler(req, res);

  assert.equal(res.result.status, 201);
  assert.equal(res.result.data.success, true);
  assert.equal(res.result.data.contactEmail, 'contact@apolloaiglobalcompany.com');
  assert.ok(res.result.data.ticketId.startsWith('TKT-'));
  assert.match(res.result.data.message, /contact@apolloaiglobalcompany\.com/);
});

test('Layer 2 Pricing: Live Stripe Payment Links are configured for $299, $999, and $9,000 tiers', async () => {
  const req = mockRequest('GET', '/v1/billing/plans');
  const res = mockResponse();
  await handler(req, res);

  assert.equal(res.result.status, 200);
  assert.equal(res.result.data.plans.length, 3);
  assert.equal(res.result.data.supportEmail, 'contact@apolloaiglobalcompany.com');
  
  const pro = res.result.data.plans.find(p => p.id === 'PRO_INDIVIDUAL');
  assert.equal(pro.priceUSD, 299);
  assert.equal(pro.stripeUrl, 'https://buy.stripe.com/3cIeV5gO2eSpf5tasu2oE19');

  const firm = res.result.data.plans.find(p => p.id === 'FIRM');
  assert.equal(firm.priceUSD, 999);
  assert.equal(firm.stripeUrl, 'https://buy.stripe.com/bJe6oz7ds4dL9L99oq2oE18');

  const ent = res.result.data.plans.find(p => p.id === 'ENTERPRISE');
  assert.equal(ent.priceUSD, 9000);
  assert.equal(ent.stripeUrl, 'https://buy.stripe.com/4gM7sDcxM11z7D1gQS2oE17');
});

test('Forgot Password & Reset Password Flow: Registered email -> reset link -> new & confirm password -> signin', async () => {
  // 1. Register user
  const signupReq = mockRequest('POST', '/v1/auth/signup', {
    name: 'Alice Investor',
    email: 'alice.reset@apollo.test',
    password: 'oldPassword123',
    plan: 'PRO_INDIVIDUAL'
  });
  const signupRes = mockResponse();
  await handler(signupReq, signupRes);
  assert.equal(signupRes.result.status, 201);

  // 2. Request reset link
  const forgotReq = mockRequest('POST', '/v1/auth/forgot-password', { email: 'alice.reset@apollo.test' });
  const forgotRes = mockResponse();
  await handler(forgotReq, forgotRes);
  assert.equal(forgotRes.result.status, 200);
  assert.equal(forgotRes.result.data.success, true);
  assert.ok(forgotRes.result.data.token);
  assert.match(forgotRes.result.data.resetUrl, /resetToken=/);

  const token = forgotRes.result.data.token;

  // 3. Verify token
  const verifyReq = mockRequest('GET', `/v1/auth/reset-password/verify?token=${token}`);
  const verifyRes = mockResponse();
  await handler(verifyReq, verifyRes);
  assert.equal(verifyRes.result.status, 200);
  assert.equal(verifyRes.result.data.valid, true);

  // 4. Reject mismatched confirmation password
  const badResetReq = mockRequest('POST', '/v1/auth/reset-password', {
    token,
    newPassword: 'newPassword999!',
    confirmPassword: 'differentPassword!'
  });
  const badResetRes = mockResponse();
  await handler(badResetReq, badResetRes);
  assert.equal(badResetRes.result.status, 400);
  assert.equal(badResetRes.result.data.error, 'PASSWORDS_DO_NOT_MATCH');

  // 5. Update password with matching new & confirmation passwords
  const resetReq = mockRequest('POST', '/v1/auth/reset-password', {
    token,
    newPassword: 'newPassword999!',
    confirmPassword: 'newPassword999!'
  });
  const resetRes = mockResponse();
  await handler(resetReq, resetRes);
  assert.equal(resetRes.result.status, 200);
  assert.equal(resetRes.result.data.success, true);

  // 6. Old password fails, new password succeeds
  const oldSigninReq = mockRequest('POST', '/v1/auth/signin', {
    email: 'alice.reset@apollo.test',
    password: 'oldPassword123'
  });
  const oldSigninRes = mockResponse();
  await handler(oldSigninReq, oldSigninRes);
  assert.equal(oldSigninRes.result.status, 401);

  const newSigninReq = mockRequest('POST', '/v1/auth/signin', {
    email: 'alice.reset@apollo.test',
    password: 'newPassword999!'
  });
  const newSigninRes = mockResponse();
  await handler(newSigninReq, newSigninRes);
  assert.equal(newSigninRes.result.status, 200);
  assert.equal(newSigninRes.result.data.success, true);
});

test('Advanced Technologies & Applications Endpoints: AI Valuation, ZK Prover, RFQ Dark Pool, PQC Seal, RWA Bridge, Surveillance', async () => {
  // AI Valuation
  const r1 = mockResponse();
  await handler(mockRequest('POST', '/v1/tech/ai-valuation', { securityId: 'SPCX-N', scenario: 'BULL' }), r1);
  assert.equal(r1.result.status, 200);
  assert.ok(r1.result.data.aiFairValueMinor > 0);
  assert.ok(r1.result.data.liquidityScore >= 40);

  // ZK Proof & Verify
  const r2 = mockResponse();
  await handler(mockRequest('POST', '/v1/tech/zk-proof', { participantId: 'PART-APOLLO', claimType: 'QUALIFIED_PURCHASER_KYC' }), r2);
  assert.equal(r2.result.status, 201);
  assert.equal(r2.result.data.eligible, true);

  const r2v = mockResponse();
  await handler(mockRequest('POST', '/v1/tech/zk-verify', { proofId: r2.result.data.proofId }), r2v);
  assert.equal(r2v.result.status, 200);
  assert.equal(r2v.result.data.valid, true);

  // RFQ Dark Pool Create -> Quote -> Accept -> DvP Settlement
  const r3 = mockResponse();
  await handler(mockRequest('POST', '/v1/tech/rfqs', { requesterId: 'PART-APOLLO', securityId: 'SPCX-N', side: 'BUY', quantity: 5000 }), r3);
  assert.equal(r3.result.status, 201);
  const rfqId = r3.result.data.id;

  const r3q = mockResponse();
  await handler(mockRequest('POST', `/v1/tech/rfqs/${rfqId}/quote`, { responderId: 'PART-SEQUOIA', priceMinor: 11325 }), r3q);
  assert.equal(r3q.result.status, 201);

  const r3a = mockResponse();
  await handler(mockRequest('POST', `/v1/tech/rfqs/${rfqId}/accept`, { quoteId: r3q.result.data.id }), r3a);
  assert.equal(r3a.result.status, 200);
  assert.equal(r3a.result.data.success, true);
  assert.ok(r3a.result.data.settlement.id);

  // Post-Quantum Hybrid Seal
  const r4 = mockResponse();
  await handler(mockRequest('POST', '/v1/tech/pqc-seal', { payload: 'CERT-SPCX-001' }), r4);
  assert.equal(r4.result.status, 201);
  assert.ok(r4.result.data.sha3_512);

  // Cross-Chain RWA Bridge
  const r5 = mockResponse();
  await handler(mockRequest('POST', '/v1/tech/bridge-tokenize', { securityId: 'SPCX-N', network: 'CANTON_INSTITUTIONAL', quantity: 5000 }), r5);
  assert.equal(r5.result.status, 201);
  assert.equal(r5.result.data.status, 'MINTED_AND_LOCKED');

  // Market Surveillance Radar
  const r6 = mockResponse();
  await handler(mockRequest('GET', '/v1/tech/surveillance'), r6);
  assert.equal(r6.result.status, 200);
  assert.equal(r6.result.data.auditChainIntact, true);
});
