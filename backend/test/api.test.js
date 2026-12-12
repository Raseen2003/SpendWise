const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-key-with-at-least-32-characters-long';

const app = require('../src/app');
const User = require('../src/models/User');
const Transaction = require('../src/models/Transaction');

const request = (url, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = {
      host: 'localhost',
      ...Object.fromEntries(
        Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
      )
    };

    if (body !== undefined) {
      const payload = typeof body === 'string' ? body : JSON.stringify(body);
      req.headers['content-type'] = req.headers['content-type'] || 'application/json';
      req.headers['content-length'] = String(Buffer.byteLength(payload));
      req.push(payload);
    }
    req.push(null);

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      origEnd(chunk, encoding, cb);

      const raw = Buffer.concat(chunks).toString('utf8');
      let parsedBody = raw;
      try {
        parsedBody = raw ? JSON.parse(raw) : null;
      } catch {
        parsedBody = raw;
      }

      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        body: parsedBody
      });
    };

    app.handle(req, res, reject);
  });

describe('SpendWise Backend Security & Validation', () => {
  it('serves /api/health with security headers', async () => {
    const res = await request('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'OK');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(res.headers['x-frame-options']);
  });

  it('returns 404 JSON for unknown /api routes', async () => {
    const res = await request('/api/nonexistent');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  it('returns 400 JSON for malformed JSON bodies', async () => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email":'
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Invalid JSON request body');
  });

  it('rejects non-string NoSQL operator payloads on /api/auth/login', async () => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: { email: { $ne: '' }, password: 'password123' }
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it('requires authentication on protected endpoints', async () => {
    const res = await request('/api/transactions');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('validates transaction creation and blocks invalid amount/date', async () => {
    const origFindUser = User.findOne;
    User.findOne = () => ({
      select: async () => ({
        userId: 'user-1',
        fullName: 'Test User',
        email: 'test@example.com',
        isActive: true
      })
    });

    try {
      const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET, { expiresIn: '1h' });

      const zeroAmountRes = await request('/api/transactions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          title: 'Zero',
          amount: 0,
          type: 'expense',
          category: 'Food',
          date: '2026-12-12'
        }
      });
      assert.equal(zeroAmountRes.status, 400);
      assert.equal(zeroAmountRes.body.success, false);

      const badDateRes = await request('/api/transactions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          title: 'Lunch',
          amount: 50,
          type: 'expense',
          category: 'Food',
          date: 'not-a-date'
        }
      });
      assert.equal(badDateRes.status, 400);
      assert.equal(badDateRes.body.success, false);
    } finally {
      User.findOne = origFindUser;
    }
  });

  it('blocks MongoDB operator injection in query params on GET /api/transactions', async () => {
    const origFindUser = User.findOne;
    const origFindTx = Transaction.find;
    const origCountTx = Transaction.countDocuments;

    let capturedFilter = null;
    User.findOne = () => ({
      select: async () => ({
        userId: 'user-1',
        fullName: 'Test User',
        email: 'test@example.com',
        isActive: true
      })
    });
    Transaction.find = (filter) => {
      capturedFilter = filter;
      return {
        sort: () => ({
          skip: () => ({
            limit: async () => []
          })
        })
      };
    };
    Transaction.countDocuments = async () => 0;

    try {
      const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const arrayRes = await request('/api/transactions?category=Food&category=Bills', {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(arrayRes.status, 400);
      assert.equal(capturedFilter, null);

      const bracketRes = await request('/api/transactions?category[$ne]=Food', {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(bracketRes.status, 200);
      assert.deepEqual(capturedFilter, { userId: 'user-1' });
    } finally {
      User.findOne = origFindUser;
      Transaction.find = origFindTx;
      Transaction.countDocuments = origCountTx;
    }
  });

  it('rejects empty title on PUT /api/transactions/:transactionId', async () => {
    const origFindUser = User.findOne;
    User.findOne = () => ({
      select: async () => ({
        userId: 'user-1',
        fullName: 'Test User',
        email: 'test@example.com',
        isActive: true
      })
    });

    try {
      const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const res = await request('/api/transactions/tx-1', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: { title: '   ' }
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
    } finally {
      User.findOne = origFindUser;
    }
  });
});
