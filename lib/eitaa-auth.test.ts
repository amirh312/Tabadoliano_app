import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { validateEitaaInitData } from './eitaa-auth';

function buildSignedInitData(
  paramsObj: Record<string, string>,
  botToken: string
): string {
  const pairs = Object.entries(paramsObj)
    .map(([k, v]) => `${k}=${v}`)
    .sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const sp = new URLSearchParams(paramsObj);
  sp.set('hash', hash);
  return sp.toString();
}

test('validateEitaaInitData accepts valid HMAC-SHA256 signed initData', () => {
  const token = 'test-eitaa-bot-token-12345';
  const now = 1797360000;
  const initData = buildSignedInitData(
    {
      auth_date: String(now - 60),
      query_id: 'AAEAAQ',
      user: JSON.stringify({ id: 987654, first_name: 'علی', username: 'ali_admin' }),
    },
    token
  );

  const res = validateEitaaInitData(initData, token, 3600, now);
  assert.equal(res.ok, true);
  assert.equal(res.mode, 'verified');
  assert.equal(res.user?.id, 987654);
  assert.equal(res.user?.username, 'ali_admin');
});

test('validateEitaaInitData rejects tampered initData', () => {
  const token = 'test-eitaa-bot-token-12345';
  const now = 1797360000;
  const initData = buildSignedInitData(
    {
      auth_date: String(now - 60),
      user: JSON.stringify({ id: 987654, first_name: 'علی' }),
    },
    token
  );
  const tampered = initData.replace('987654', '111111');
  const res = validateEitaaInitData(tampered, token, 3600, now);
  assert.equal(res.ok, false);
  assert.equal(res.mode, 'invalid');
});

test('validateEitaaInitData reports unconfigured when bot token is missing', () => {
  const initData = buildSignedInitData(
    {
      auth_date: '1797360000',
      user: JSON.stringify({ id: 55, first_name: 'سارا' }),
    },
    'any'
  );
  const res = validateEitaaInitData(initData, '');
  assert.equal(res.ok, false);
  assert.equal(res.mode, 'unconfigured');
  assert.equal(res.user?.first_name, 'سارا');
});
