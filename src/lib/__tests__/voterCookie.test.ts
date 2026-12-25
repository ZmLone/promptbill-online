import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVoterCookieOptions,
  isHttpsRequest,
  VOTER_COOKIE_MAX_AGE_SECONDS,
  VOTER_COOKIE_NAME,
} from '../voterCookie.ts';
import { fingerprintVoter, getVoteState, toggleVote } from '../votesServer.ts';

describe('voterCookie & voting continuity', () => {
  it('sets Secure=true on HTTPS and behind x-forwarded-proto: https', () => {
    const httpsReq = new Request('https://promptbill.online/api/votes', { method: 'POST' });
    assert.equal(isHttpsRequest(httpsReq, 'development'), true);
    assert.deepEqual(buildVoterCookieOptions(httpsReq, 'development'), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: VOTER_COOKIE_MAX_AGE_SECONDS,
      secure: true,
    });

    const proxiedReq = new Request('http://internal.worker/api/votes', {
      method: 'POST',
      headers: { 'x-forwarded-proto': 'https' },
    });
    assert.equal(isHttpsRequest(proxiedReq, 'production'), true);
    assert.equal(buildVoterCookieOptions(proxiedReq, 'production').secure, true);
  });

  it('keeps Secure=false on local HTTP dev requests and uses 90-day retention', () => {
    assert.equal(VOTER_COOKIE_NAME, 'promptbill_voter');
    assert.equal(VOTER_COOKIE_MAX_AGE_SECONDS, 60 * 60 * 24 * 90);

    for (const url of ['http://localhost:3000/api/votes', 'http://127.0.0.1:8787/api/votes']) {
      const req = new Request(url, { method: 'POST' });
      assert.equal(isHttpsRequest(req, 'production'), false);
      const opts = buildVoterCookieOptions(req, 'production');
      assert.equal(opts.secure, false);
      assert.equal(opts.httpOnly, true);
      assert.equal(opts.sameSite, 'lax');
      assert.equal(opts.path, '/');
    }

    const explicitHttp = new Request('https://promptbill.online/api/votes', {
      headers: { 'x-forwarded-proto': 'http' },
    });
    assert.equal(isHttpsRequest(explicitHttp, 'production'), false);
  });

  it('preserves vote toggle continuity across first mint and subsequent cookie request', async () => {
    const slug = 'test-cookie-continuity-model';
    const voterId = '11111111-2222-3333-4444-555555555555';
    const firstReq = new Request('https://promptbill.online/api/votes', {
      method: 'POST',
      headers: { 'user-agent': 'TestBrowser/1.0', 'x-forwarded-for': '203.0.113.10' },
    });
    const fp1 = fingerprintVoter(firstReq, voterId);
    const voted = await toggleVote(slug, fp1);
    assert.equal(voted.voted, true);
    assert.equal(voted.count, 1);

    const secondReq = new Request('https://promptbill.online/api/votes', {
      method: 'POST',
      headers: {
        'user-agent': 'TestBrowser/1.0',
        'x-forwarded-for': '203.0.113.10',
        cookie: `${VOTER_COOKIE_NAME}=${voterId}`,
      },
    });
    const fp2 = fingerprintVoter(secondReq);
    assert.equal(fp1, fp2);

    const state = await getVoteState(fp2, [slug]);
    assert.deepEqual(state.voted, [slug]);
    assert.equal(state.counts[slug], 1);

    const unvoted = await toggleVote(slug, fp2);
    assert.equal(unvoted.voted, false);
    assert.equal(unvoted.count, 0);
  });
});
