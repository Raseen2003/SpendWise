const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-key-with-at-least-32-characters-long';

const app = require('../src/app');
const User = require('../src/models/User');
const Transaction = require('../src/models/Transaction');
const Budget = require('../src/models/Budget');
const RecurringTransaction = require('../src/models/RecurringTransaction');
const SavingsGoal = require('../src/models/SavingsGoal');
const { getDateInConfiguredTimeZone } = require('../src/services/recurringScheduler');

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

    const budgetsRes = await request('/api/budgets?month=2026-12');
    assert.equal(budgetsRes.status, 401);

    const goalsRes = await request('/api/goals');
    assert.equal(goalsRes.status, 401);
  });

  it('saves the signed-in user theme preference', async () => {
    const origFindUser = User.findOne;
    const origUpdateUser = User.findOneAndUpdate;
    let capturedUpdate;
    const user = {
      userId: 'user-1',
      preferences: { theme: 'dark' }
    };
    User.findOne = () => ({
      select: async () => ({ ...user, isActive: true })
    });
    User.findOneAndUpdate = async (filter, update) => {
      capturedUpdate = { filter, update };
      return user;
    };

    try {
      const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const res = await request('/api/auth/me/preferences', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: { theme: 'dark' }
      });

      assert.equal(res.status, 200);
      assert.deepEqual(capturedUpdate.filter, { userId: 'user-1', isActive: true });
      assert.deepEqual(capturedUpdate.update, { $set: { 'preferences.theme': 'dark' } });
      assert.deepEqual(res.body.preferences, { theme: 'dark' });
    } finally {
      User.findOne = origFindUser;
      User.findOneAndUpdate = origUpdateUser;
    }
  });

  it('saves monthly budgets scoped to the authenticated user', async () => {
    const origFindUser = User.findOne;
    const origUpdateBudget = Budget.findOneAndUpdate;
    let capturedFilter;
    User.findOne = () => ({
      select: async () => ({
        userId: 'user-1',
        fullName: 'Test User',
        email: 'test@example.com',
        isActive: true
      })
    });
    Budget.findOneAndUpdate = (filter, update) => {
      capturedFilter = filter;
      return {
        lean: async () => ({
          month: filter.month,
          categories: update.$set.categories
        })
      };
    };

    try {
      const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const month = getDateInConfiguredTimeZone().slice(0, 7);
      const res = await request('/api/budgets', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: { month, categories: { Food: 12000, Bills: 5000 } }
      });

      assert.equal(res.status, 200);
      assert.deepEqual(capturedFilter, { userId: 'user-1', month });
      assert.deepEqual(res.body.budget.categories, { Food: 12000, Bills: 5000 });
    } finally {
      User.findOne = origFindUser;
      Budget.findOneAndUpdate = origUpdateBudget;
    }
  });

  it('creates recurring transactions with reminders enabled by default', async () => {
    const origFindUser = User.findOne;
    const origCreate = RecurringTransaction.create;
    let capturedRecurring;
    User.findOne = () => ({
      select: async () => ({
        userId: 'user-1',
        fullName: 'Test User',
        email: 'test@example.com',
        isActive: true
      })
    });
    RecurringTransaction.create = async (data) => {
      capturedRecurring = data;
      return { _id: 'recurring-1', ...data };
    };

    try {
      const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const res = await request('/api/recurring', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          title: 'Rent',
          amount: 15000,
          type: 'expense',
          category: 'Bills',
          frequency: 'monthly',
          nextDueDate: getDateInConfiguredTimeZone(),
          autoLog: false
        }
      });

      assert.equal(res.status, 201);
      assert.equal(capturedRecurring.userId, 'user-1');
      assert.equal(capturedRecurring.autoLog, false);
      assert.equal(capturedRecurring.anchorDay, Number(capturedRecurring.nextDueDate.slice(8, 10)));
    } finally {
      User.findOne = origFindUser;
      RecurringTransaction.create = origCreate;
    }
  });

  it('creates savings goals for the authenticated user', async () => {
    const origFindUser = User.findOne;
    const origCreate = SavingsGoal.create;
    let capturedGoal;
    User.findOne = () => ({
      select: async () => ({
        userId: 'user-1',
        fullName: 'Test User',
        email: 'test@example.com',
        isActive: true
      })
    });
    SavingsGoal.create = async (data) => {
      capturedGoal = data;
      return { _id: 'goal-1', savedAmount: 0, ...data };
    };

    try {
      const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const res = await request('/api/goals', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          name: 'Emergency fund',
          targetAmount: 50000,
          targetDate: '2027-12-31'
        }
      });

      assert.equal(res.status, 201);
      assert.equal(capturedGoal.userId, 'user-1');
      assert.equal(capturedGoal.name, 'Emergency fund');
      assert.equal(res.body.goal.targetAmount, 50000);
    } finally {
      User.findOne = origFindUser;
      SavingsGoal.create = origCreate;
    }
  });

  it('does not expose reset-token behavior when email delivery is unconfigured', async () => {
    const oldApiKey = process.env.RESEND_API_KEY;
    const oldFrom = process.env.PASSWORD_RESET_FROM;
    delete process.env.RESEND_API_KEY;
    delete process.env.PASSWORD_RESET_FROM;

    try {
      const res = await request('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: 'person@example.com' }
      });
      assert.equal(res.status, 503);
      assert.equal(res.body.success, false);
      assert.equal(res.body.message.includes('person@example.com'), false);
    } finally {
      if (oldApiKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = oldApiKey;
      if (oldFrom === undefined) delete process.env.PASSWORD_RESET_FROM;
      else process.env.PASSWORD_RESET_FROM = oldFrom;
    }
  });

  it('sends a hashed one-time password reset token through Resend', async () => {
    const oldApiKey = process.env.RESEND_API_KEY;
    const oldFrom = process.env.PASSWORD_RESET_FROM;
    const oldFrontendUrl = process.env.FRONTEND_URL;
    const oldFetch = global.fetch;
    const origFindUser = User.findOne;
    const origFindOneAndUpdate = User.findOneAndUpdate;
    let capturedEmail;
    let capturedReset;
    const user = {
      userId: 'user-1',
      email: 'person@example.com',
      passwordResetTokenHash: undefined,
      passwordResetExpiresAt: undefined,
      save: async () => {}
    };

    process.env.RESEND_API_KEY = 'test-resend-key';
    process.env.PASSWORD_RESET_FROM = 'SpendWise <noreply@example.com>';
    process.env.FRONTEND_URL = 'https://spendwise.example';
    global.fetch = async (url, options) => {
      capturedEmail = { url, body: JSON.parse(options.body) };
      return { ok: true, status: 200 };
    };
    User.findOne = async () => user;
    User.findOneAndUpdate = async (filter, update) => {
      capturedReset = { filter, update };
      return user;
    };

    try {
      const requestResponse = await request('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: ' Person@Example.com ' }
      });

      assert.equal(requestResponse.status, 200);
      assert.equal(capturedEmail.url, 'https://api.resend.com/emails');
      assert.equal(capturedEmail.body.to[0], 'person@example.com');
      const tokenMatch = capturedEmail.body.text.match(/[?&]token=([a-f0-9]{64})/);
      assert.ok(tokenMatch);
      assert.equal(user.passwordResetTokenHash.length, 64);
      assert.notEqual(user.passwordResetTokenHash, tokenMatch[1]);
      assert.equal(
        user.passwordResetTokenHash,
        crypto.createHash('sha256').update(tokenMatch[1]).digest('hex')
      );

      const resetResponse = await request('/api/auth/reset-password', {
        method: 'POST',
        body: { token: tokenMatch[1], password: 'new-password-123' }
      });
      assert.equal(resetResponse.status, 200);
      assert.equal(capturedReset.filter.passwordResetTokenHash, user.passwordResetTokenHash);
      assert.equal(capturedReset.update.$inc.authTokenVersion, 1);
      assert.equal(capturedReset.update.$unset.passwordResetTokenHash, 1);
      assert.notEqual(capturedReset.update.$set.password, 'new-password-123');
    } finally {
      User.findOne = origFindUser;
      User.findOneAndUpdate = origFindOneAndUpdate;
      global.fetch = oldFetch;
      if (oldApiKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = oldApiKey;
      if (oldFrom === undefined) delete process.env.PASSWORD_RESET_FROM;
      else process.env.PASSWORD_RESET_FROM = oldFrom;
      if (oldFrontendUrl === undefined) delete process.env.FRONTEND_URL;
      else process.env.FRONTEND_URL = oldFrontendUrl;
    }
  });

  it('invalidates old authentication tokens after a password reset', async () => {
    const origFindUser = User.findOne;
    User.findOne = () => ({
      select: async () => ({
        userId: 'user-1',
        fullName: 'Test User',
        email: 'test@example.com',
        authTokenVersion: 1,
        isActive: true
      })
    });

    try {
      const token = jwt.sign(
        { userId: 'user-1', tokenVersion: 0 },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
      const res = await request('/api/goals', {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(res.status, 401);
    } finally {
      User.findOne = origFindUser;
    }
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
        select: () => ({
          sort: () => ({
            skip: () => ({
              limit: () => ({
                lean: async () => []
              })
            })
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
