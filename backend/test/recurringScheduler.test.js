const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const RecurringTransaction = require('../src/models/RecurringTransaction');
const Transaction = require('../src/models/Transaction');
const {
  getNextDueDate,
  processDueRecurringTransactions
} = require('../src/services/recurringScheduler');

describe('Recurring transaction scheduling', () => {
  it('preserves the original monthly day across short months', () => {
    assert.equal(getNextDueDate('2026-01-31', 'monthly', 31), '2026-02-28');
    assert.equal(getNextDueDate('2026-02-28', 'monthly', 31), '2026-03-31');
  });

  it('advances weekly schedules by seven calendar days', () => {
    assert.equal(getNextDueDate('2026-12-12', 'weekly', 12), '2026-12-19');
  });

  it('creates a uniquely keyed transaction and advances its schedule', async () => {
    const originalFind = RecurringTransaction.find;
    const originalUpdate = RecurringTransaction.updateOne;
    const originalCreate = Transaction.create;
    const updates = [];
    const transactions = [];

    RecurringTransaction.find = () => ({
      limit: async () => [{
        _id: 'recurring-1',
        userId: 'user-1',
        title: 'Rent',
        amount: 15000,
        type: 'expense',
        category: 'Bills',
        frequency: 'monthly',
        nextDueDate: '2026-01-31',
        anchorDay: 31
      }]
    });
    Transaction.create = async transaction => {
      transactions.push(transaction);
    };
    RecurringTransaction.updateOne = async (...args) => {
      updates.push(args);
      return { matchedCount: 1 };
    };

    try {
      await processDueRecurringTransactions('2026-01-31');
      assert.equal(transactions.length, 1);
      assert.equal(transactions[0].recurrenceKey, 'recurring-1:2026-01-31');
      assert.equal(transactions[0].date, '2026-01-31');
      assert.deepEqual(updates[0], [
        { _id: 'recurring-1', nextDueDate: '2026-01-31' },
        { $set: { nextDueDate: '2026-02-28' } }
      ]);
    } finally {
      RecurringTransaction.find = originalFind;
      RecurringTransaction.updateOne = originalUpdate;
      Transaction.create = originalCreate;
    }
  });
});
