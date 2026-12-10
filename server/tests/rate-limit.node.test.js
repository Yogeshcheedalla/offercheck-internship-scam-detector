process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-0123456789';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_ENABLED = 'true';
process.env.RATE_LIMIT_WINDOW_MINUTES = '15';
process.env.RATE_LIMIT_AUTH_MAX = '2';
process.env.RATE_LIMIT_API_MAX = '50';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');

const app = createApp();
let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

test('login attempts are limited and return 429 with a JSON message', async () => {
  const attempt = () =>
    request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'wrongpass' });
  const first = await attempt();
  const second = await attempt();
  const third = await attempt();
  assert.equal(first.status, 401);
  assert.equal(second.status, 401);
  assert.equal(third.status, 429);
  assert.equal(third.body.error, 'Too many requests, please try again later');
  assert.ok(third.headers['ratelimit'] || third.headers['ratelimit-limit']);
});

test('the limiter does not block the health check', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
});
