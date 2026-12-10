process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-0123456789';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_ENABLED = 'false';
const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');

const app = createApp();

let mongod;
before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.connection.syncIndexes();
});
after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
});

async function register(email = 'a@example.com') {
  const res = await request(app).post('/api/auth/register').send({ name: 'Asha', email, password: 'password123' });
  return res.body.token;
}
const authed = (t) => ({ Authorization: `Bearer ${t}` });
const posting = {
  text: 'Registration fee Rs 999 required to confirm your seat. 100% placement guaranteed. WhatsApp only for details.',
  company: 'Global Tech Hub',
  contactEmail: 'hr.globaltech@gmail.com',
  stipend: 90000,
};

describe('auth', () => {
  test('register, duplicate, validation and login', async () => {
    const ok = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Asha', email: 'A@Example.com', password: 'password123' });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.user.email, 'a@example.com');
    assert.equal(ok.body.user.passwordHash, undefined);
    assert.equal(
      (
        await request(app)
          .post('/api/auth/register')
          .send({ name: 'B', email: 'a@example.com', password: 'password123' })
      ).status,
      409
    );
    const bad = await request(app).post('/api/auth/register').send({ name: 'x', email: 'nope', password: '123' });
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.body.details.map((d) => d.field).sort(), ['email', 'password']);
    assert.equal(
      (await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'password123' })).status,
      200
    );
    assert.equal(
      (await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'wrongpass1' })).status,
      401
    );
  });
});

describe('checks', () => {
  test('require a valid token', async () => {
    assert.equal((await request(app).post('/api/checks').send(posting)).status, 401);
    assert.equal((await request(app).get('/api/checks').set('Authorization', 'Bearer junk')).status, 401);
  });
  test('create a check, get a scored result, read it back', async () => {
    const t = await register();
    const res = await request(app).post('/api/checks').set(authed(t)).send(posting);
    assert.equal(res.status, 201);
    assert.equal(res.body.level, 'high');
    for (const x of ['FEE_REQUESTED', 'GUARANTEED_OUTCOME', 'FREE_EMAIL_CONTACT'])
      assert.ok(
        res.body.flags.map((f) => f.id).includes(x),
        `expected res.body.flags.map((f) => f.id) to include ${x}`
      );
    const one = await request(app).get(`/api/checks/${res.body._id}`).set(authed(t));
    assert.equal(one.status, 200);
    assert.equal(one.body.score, res.body.score);
  });
  test('validation errors are specific', async () => {
    const t = await register();
    const res = await request(app)
      .post('/api/checks')
      .set(authed(t))
      .send({ text: 'short', contactEmail: 'not-an-email', stipend: -1 });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.details.map((d) => d.field).sort(), ['contactEmail', 'stipend', 'text']);
  });
  test('history is paged, newest first, and excludes the long text', async () => {
    const t = await register();
    for (let i = 0; i < 3; i += 1) {
      await request(app)
        .post('/api/checks')
        .set(authed(t))
        .send({ ...posting, company: `Co ${i}` });
    }
    const page = await request(app).get('/api/checks?limit=2&page=1').set(authed(t));
    assert.equal(page.body.total, 3);
    assert.equal(page.body.items.length, 2);
    assert.equal(page.body.items[0].company, 'Co 2');
    assert.equal(page.body.items[0].text, undefined);
    assert.equal((await request(app).get('/api/checks?limit=2&page=2').set(authed(t))).body.items.length, 1);
  });
  test('users only see and delete their own checks; bad ids are rejected', async () => {
    const t1 = await register('one@example.com');
    const t2 = await register('two@example.com');
    const mine = await request(app).post('/api/checks').set(authed(t1)).send(posting);
    assert.equal((await request(app).get(`/api/checks/${mine.body._id}`).set(authed(t2))).status, 404);
    assert.equal((await request(app).delete(`/api/checks/${mine.body._id}`).set(authed(t2))).status, 404);
    assert.equal((await request(app).get('/api/checks/123').set(authed(t1))).status, 400);
    assert.equal((await request(app).delete(`/api/checks/${mine.body._id}`).set(authed(t1))).status, 204);
  });
});

describe('reports', () => {
  test('a report raises later scores for that company (name variants match)', async () => {
    const t1 = await register('one@example.com');
    const t2 = await register('two@example.com');
    const before = await request(app)
      .post('/api/checks')
      .set(authed(t2))
      .send({ ...posting, company: 'Global Tech Hub Pvt Ltd' });
    const rep = await request(app)
      .post('/api/reports')
      .set(authed(t1))
      .send({ company: 'GLOBAL TECH HUB', category: 'asked_for_fee', details: 'Asked for Rs 999' });
    assert.equal(rep.status, 201);
    const after = await request(app)
      .post('/api/checks')
      .set(authed(t2))
      .send({ ...posting, company: 'Global Tech Hub Pvt Ltd' });
    assert.ok(after.body.flags.map((f) => f.id).includes('COMMUNITY_REPORTS'));
    assert.ok(after.body.score >= before.body.score);
  });
  test('duplicate report by the same user and category is rejected', async () => {
    const t = await register();
    const body = { company: 'Shady Co', category: 'fake_job' };
    assert.equal((await request(app).post('/api/reports').set(authed(t)).send(body)).status, 201);
    assert.equal((await request(app).post('/api/reports').set(authed(t)).send(body)).status, 409);
    assert.equal(
      (
        await request(app)
          .post('/api/reports')
          .set(authed(t))
          .send({ ...body, category: 'harassment' })
      ).status,
      201
    );
  });
  test('summary shows counts only, and validates input', async () => {
    const t1 = await register('one@example.com');
    const t2 = await register('two@example.com');
    await request(app)
      .post('/api/reports')
      .set(authed(t1))
      .send({ company: 'Shady Co', category: 'fake_job', details: 'secret detail' });
    await request(app).post('/api/reports').set(authed(t2)).send({ company: 'shady co.', category: 'fake_job' });
    const s = await request(app).get('/api/reports/summary?company=Shady%20Co').set(authed(t1));
    assert.equal(s.body.total, 2);
    assert.deepEqual(s.body.byCategory, { fake_job: 2 });
    assert.ok(!JSON.stringify(s.body).includes('secret detail'));
    assert.equal((await request(app).get('/api/reports/summary').set(authed(t1))).status, 400);
    assert.equal(
      (await request(app).post('/api/reports').set(authed(t1)).send({ company: 'X', category: 'nope' })).status,
      400
    );
  });
});

describe('http edge cases', () => {
  test('health reports ok and the database state', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.db, 'up');
    assert.equal(typeof res.body.uptimeSeconds, 'number');
  });
  test('every response carries an x-request-id header', async () => {
    const res = await request(app).get('/api/health');
    assert.ok(res.headers['x-request-id']);
    const echoed = await request(app).get('/api/health').set('x-request-id', 'abc-123');
    assert.equal(echoed.headers['x-request-id'], 'abc-123');
  });
  test('unknown routes return a JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    assert.equal(res.status, 404);
    assert.equal(res.body.error, 'Not found');
  });
  test('malformed JSON returns 400, not 500', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email": ');
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Invalid JSON body');
  });
  test('unknown fields are rejected instead of silently ignored', async () => {
    const token = await register('strict@example.com');
    const res = await request(app)
      .post('/api/checks')
      .set(authed(token))
      .send({ ...posting, isAdmin: true });
    assert.equal(res.status, 400);
    assert.ok(res.body.details.some((d) => d.message.toLowerCase().includes('unrecognized')));
  });
  test('a posting over the 8000 character limit is rejected', async () => {
    const token = await register('long@example.com');
    const res = await request(app)
      .post('/api/checks')
      .set(authed(token))
      .send({ text: 'a'.repeat(8001) });
    assert.equal(res.status, 400);
    assert.equal(res.body.details[0].field, 'text');
  });
  test('page size is capped at 50', async () => {
    const token = await register('page@example.com');
    const res = await request(app).get('/api/checks?limit=500').set(authed(token));
    assert.equal(res.status, 200);
    assert.equal(res.body.limit, 50);
  });
  test('invalid page query returns 400 naming field page', async () => {
    const token = await register('badpage@example.com');
    for (const q of ['abc', '0']) {
      const res = await request(app).get(`/api/checks?page=${q}`).set(authed(token));
      assert.equal(res.status, 400);
      assert.equal(res.body.details[0].field, 'page');
    }
  });
  test('a company with no reports summarises to zero', async () => {
    const token = await register('zero@example.com');
    const res = await request(app).get('/api/reports/summary?company=Nobody%20Ltd').set(authed(token));
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 0);
  });
  test('token signed with a different secret returns 401', async () => {
    const badToken = jwt.sign({ sub: new mongoose.Types.ObjectId().toString() }, 'wrong-secret-key-0123456789');
    const res = await request(app).get('/api/checks').set(authed(badToken));
    assert.equal(res.status, 401);
  });
  test('expired token returns 401', async () => {
    const expiredToken = jwt.sign({ sub: new mongoose.Types.ObjectId().toString() }, process.env.JWT_SECRET, {
      expiresIn: '-1s',
    });
    const res = await request(app).get('/api/checks').set(authed(expiredToken));
    assert.equal(res.status, 401);
  });
  test('oversized JSON body over 100kb returns 413', async () => {
    const token = await register('big@example.com');
    const res = await request(app)
      .post('/api/checks')
      .set(authed(token))
      .send({ text: 'a'.repeat(200000) });
    assert.equal(res.status, 413);
  });
});
