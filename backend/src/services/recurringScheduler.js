const RecurringTransaction = require('../models/RecurringTransaction');
const Transaction = require('../models/Transaction');

const getDateInConfiguredTimeZone = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const getNextDueDate = (dueDate, frequency, anchorDay) => {
  const [year, month, day] = dueDate.split('-').map(Number);
  if (frequency === 'weekly') {
    return new Date(Date.UTC(year, month - 1, day + 7))
      .toISOString()
      .slice(0, 10);
  }

  const nextMonth = new Date(Date.UTC(year, month, 1));
  const nextYearNumber = nextMonth.getUTCFullYear();
  const nextMonthNumber = nextMonth.getUTCMonth();
  const lastDay = new Date(Date.UTC(
    nextYearNumber,
    nextMonthNumber + 1,
    0
  )).getUTCDate();
  const nextDay = Math.min(anchorDay || day, lastDay);

  return [
    nextYearNumber,
    String(nextMonthNumber + 1).padStart(2, '0'),
    String(nextDay).padStart(2, '0')
  ].join('-');
};

const processDueRecurringTransactions = async (today = getDateInConfiguredTimeZone()) => {
  const dueItems = await RecurringTransaction.find({
    isActive: true,
    autoLog: true,
    nextDueDate: { $lte: today }
  }).limit(500);

  for (const item of dueItems) {
    const dueDate = item.nextDueDate;
    const recurrenceKey = `${item._id}:${dueDate}`;

    try {
      await Transaction.create({
        userId: item.userId,
        title: item.title,
        amount: item.amount,
        type: item.type,
        category: item.category,
        date: dueDate,
        note: 'Automatically created from a recurring transaction',
        recurrenceKey
      });
    } catch (error) {
      if (error?.code !== 11000) {
        console.error(`Unable to auto-log recurring transaction ${item._id}:`, error);
        continue;
      }
    }

    const nextDueDate = getNextDueDate(
      dueDate,
      item.frequency,
      item.anchorDay
    );
    await RecurringTransaction.updateOne(
      { _id: item._id, nextDueDate: dueDate },
      { $set: { nextDueDate } }
    );
  }
};

const startRecurringScheduler = () => {
  let isRunning = false;
  const run = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await processDueRecurringTransactions();
    } catch (error) {
      console.error('Recurring transaction scheduler failed:', error);
    } finally {
      isRunning = false;
    }
  };

  void run();
  return setInterval(run, 60 * 1000);
};

module.exports = {
  getDateInConfiguredTimeZone,
  getNextDueDate,
  processDueRecurringTransactions,
  startRecurringScheduler
};
