const Budget = require('../models/Budget');
const RecurringTransaction = require('../models/RecurringTransaction');
const SavingsGoal = require('../models/SavingsGoal');
const Transaction = require('../models/Transaction');
const {
  getDateInConfiguredTimeZone,
  getNextDueDate
} = require('../services/recurringScheduler');

const budgetCategories = new Set([
  'Food',
  'Shopping',
  'Transport',
  'Bills',
  'Entertainment',
  'Health',
  'Education',
  'Other'
]);

const isValidMonth = (month) =>
  typeof month === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
  month <= getDateInConfiguredTimeZone().slice(0, 7);

const isValidDate = (date) =>
  typeof date === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) &&
  new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;

const serializeBudget = (budget) => ({
  ...budget,
  exists: true,
  categories: budget.categories instanceof Map
    ? Object.fromEntries(budget.categories)
    : budget.categories || {}
});

const getBudgets = async (req, res) => {
  const { month } = req.query;
  if (!isValidMonth(month)) {
    return res.status(400).json({
      success: false,
      message: 'A valid current or past month is required'
    });
  }

  const budget = await Budget.findOne({
    userId: req.user.userId,
    month
  }).lean();

  return res.status(200).json({
    success: true,
    budget: budget ? serializeBudget(budget) : { month, categories: {}, exists: false }
  });
};

const saveBudgets = async (req, res) => {
  const { month, categories } = req.body;
  if (!isValidMonth(month) || !categories || typeof categories !== 'object' ||
      Array.isArray(categories)) {
    return res.status(400).json({
      success: false,
      message: 'A valid month and category budgets are required'
    });
  }

  const sanitizedCategories = {};
  for (const [category, amount] of Object.entries(categories)) {
    if (!budgetCategories.has(category) ||
        typeof amount !== 'number' ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > 1000000000) {
      return res.status(400).json({
        success: false,
        message: 'Category budgets must use valid categories and positive amounts'
      });
    }

    sanitizedCategories[category] = Math.round(amount * 100) / 100;
  }

  const budget = await Budget.findOneAndUpdate(
    { userId: req.user.userId, month },
    { $set: { categories: sanitizedCategories } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();

  return res.status(200).json({ success: true, budget: serializeBudget(budget) });
};

const listRecurring = async (req, res) => {
  const recurring = await RecurringTransaction.find({
    userId: req.user.userId
  }).sort({ nextDueDate: 1, createdAt: -1 }).lean();

  return res.status(200).json({ success: true, recurring });
};

const createRecurring = async (req, res) => {
  const { title, amount, type, category, frequency, nextDueDate, autoLog } = req.body;
  if (
    typeof title !== 'string' || !title.trim() || title.trim().length > 120 ||
    !Number.isFinite(amount) || amount <= 0 || amount > 1000000000 ||
    !['income', 'expense'].includes(type) ||
    typeof category !== 'string' || !category.trim() || category.trim().length > 50 ||
    !['weekly', 'monthly'].includes(frequency) ||
    !isValidDate(nextDueDate) ||
    nextDueDate < getDateInConfiguredTimeZone() ||
    typeof autoLog !== 'boolean'
  ) {
    return res.status(400).json({
      success: false,
      message: 'Provide a valid title, amount, type, category, frequency, future due date, and auto-log choice'
    });
  }

  const recurring = await RecurringTransaction.create({
    userId: req.user.userId,
    title: title.trim(),
    amount: Math.round(amount * 100) / 100,
    type,
    category: category.trim(),
    frequency,
    nextDueDate,
    anchorDay: Number(nextDueDate.slice(8, 10)),
    autoLog
  });

  return res.status(201).json({ success: true, recurring });
};

const updateRecurring = async (req, res) => {
  const updates = {};
  const allowedFields = ['title', 'amount', 'type', 'category', 'frequency', 'autoLog', 'isActive'];

  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      updates[field] = req.body[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({
      success: false,
      message: 'No valid recurring transaction fields were provided'
    });
  }

  if (updates.title !== undefined &&
      (typeof updates.title !== 'string' || !updates.title.trim() || updates.title.length > 120)) {
    return res.status(400).json({ success: false, message: 'Title is invalid' });
  }
  if (updates.amount !== undefined &&
      (typeof updates.amount !== 'number' || !Number.isFinite(updates.amount) ||
       updates.amount <= 0 || updates.amount > 1000000000)) {
    return res.status(400).json({ success: false, message: 'Amount is invalid' });
  }
  if (updates.type !== undefined && !['income', 'expense'].includes(updates.type)) {
    return res.status(400).json({ success: false, message: 'Transaction type is invalid' });
  }
  if (updates.category !== undefined &&
      (typeof updates.category !== 'string' || !updates.category.trim() || updates.category.length > 50)) {
    return res.status(400).json({ success: false, message: 'Category is invalid' });
  }
  if (updates.frequency !== undefined && !['weekly', 'monthly'].includes(updates.frequency)) {
    return res.status(400).json({ success: false, message: 'Frequency is invalid' });
  }
  if (updates.autoLog !== undefined && typeof updates.autoLog !== 'boolean') {
    return res.status(400).json({ success: false, message: 'Auto-log choice is invalid' });
  }
  if (updates.isActive !== undefined && typeof updates.isActive !== 'boolean') {
    return res.status(400).json({ success: false, message: 'Active choice is invalid' });
  }

  const recurring = await RecurringTransaction.findOneAndUpdate(
    { _id: req.params.recurringId, userId: req.user.userId },
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!recurring) {
    return res.status(404).json({ success: false, message: 'Recurring transaction not found' });
  }

  return res.status(200).json({ success: true, recurring });
};

const deleteRecurring = async (req, res) => {
  const recurring = await RecurringTransaction.findOneAndDelete({
    _id: req.params.recurringId,
    userId: req.user.userId
  });
  if (!recurring) {
    return res.status(404).json({ success: false, message: 'Recurring transaction not found' });
  }

  return res.status(200).json({ success: true });
};

const completeRecurring = async (req, res) => {
  const recurring = await RecurringTransaction.findOne({
    _id: req.params.recurringId,
    userId: req.user.userId,
    isActive: true,
    autoLog: false
  });
  if (!recurring) {
    return res.status(404).json({
      success: false,
      message: 'Active reminder-only transaction not found'
    });
  }

  const dueDate = recurring.nextDueDate;
  if (dueDate > getDateInConfiguredTimeZone()) {
    return res.status(400).json({
      success: false,
      message: 'This recurring transaction is not due yet'
    });
  }

  const recurrenceKey = `${recurring._id}:${dueDate}`;
  try {
    await Transaction.create({
      userId: recurring.userId,
      title: recurring.title,
      amount: recurring.amount,
      type: recurring.type,
      category: recurring.category,
      date: dueDate,
      note: 'Logged from a recurring transaction reminder',
      recurrenceKey
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }

  const nextDueDate = getNextDueDate(
    dueDate,
    recurring.frequency,
    recurring.anchorDay
  );
  const update = await RecurringTransaction.updateOne(
    { _id: recurring._id, nextDueDate: dueDate },
    { $set: { nextDueDate } }
  );
  if (update.matchedCount === 0) {
    return res.status(409).json({
      success: false,
      message: 'This reminder was already completed. Refresh to see the next due date.'
    });
  }

  return res.status(200).json({
    success: true,
    nextDueDate,
    message: 'Transaction logged and next due date scheduled.'
  });
};

const listGoals = async (req, res) => {
  const goals = await SavingsGoal.find({
    userId: req.user.userId
  }).sort({ createdAt: -1 }).lean();

  return res.status(200).json({ success: true, goals });
};

const createGoal = async (req, res) => {
  const { name, targetAmount, targetDate } = req.body;
  if (
    typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
    !Number.isFinite(targetAmount) || targetAmount < 1 || targetAmount > 1000000000 ||
    (targetDate !== undefined && targetDate !== null && targetDate !== '' && !isValidDate(targetDate))
  ) {
    return res.status(400).json({
      success: false,
      message: 'Provide a valid goal name, target amount, and optional target date'
    });
  }

  const goal = await SavingsGoal.create({
    userId: req.user.userId,
    name: name.trim(),
    targetAmount: Math.round(targetAmount * 100) / 100,
    targetDate: targetDate || null
  });

  return res.status(201).json({ success: true, goal });
};

const updateGoal = async (req, res) => {
  const updates = {};
  if (Object.prototype.hasOwnProperty.call(req.body, 'name')) {
    updates.name = req.body.name;
  }
  if (Object.prototype.hasOwnProperty.call(req.body, 'targetAmount')) {
    updates.targetAmount = req.body.targetAmount;
  }
  if (Object.prototype.hasOwnProperty.call(req.body, 'targetDate')) {
    updates.targetDate = req.body.targetDate || null;
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ success: false, message: 'No goal fields were provided' });
  }
  if (updates.name !== undefined &&
      (typeof updates.name !== 'string' || !updates.name.trim() || updates.name.length > 80)) {
    return res.status(400).json({ success: false, message: 'Goal name is invalid' });
  }
  if (updates.targetAmount !== undefined &&
      (typeof updates.targetAmount !== 'number' || !Number.isFinite(updates.targetAmount) ||
       updates.targetAmount < 1 || updates.targetAmount > 1000000000)) {
    return res.status(400).json({ success: false, message: 'Target amount is invalid' });
  }
  if (updates.targetDate !== undefined &&
      updates.targetDate !== null && !isValidDate(updates.targetDate)) {
    return res.status(400).json({ success: false, message: 'Target date is invalid' });
  }

  const sanitizedUpdates = { ...updates };
  if (updates.name !== undefined) sanitizedUpdates.name = updates.name.trim();
  if (updates.targetAmount !== undefined) {
    sanitizedUpdates.targetAmount = Math.round(updates.targetAmount * 100) / 100;
  }
  const filter = {
    _id: req.params.goalId,
    userId: req.user.userId
  };
  if (sanitizedUpdates.targetAmount !== undefined) {
    filter.$expr = {
      $lte: ['$savedAmount', sanitizedUpdates.targetAmount]
    };
  }

  const goal = await SavingsGoal.findOneAndUpdate(
    filter,
    { $set: sanitizedUpdates },
    { new: true, runValidators: true }
  );
  if (!goal) {
    const exists = await SavingsGoal.exists({
      _id: req.params.goalId,
      userId: req.user.userId
    });
    return res.status(exists ? 400 : 404).json({
      success: false,
      message: exists
        ? 'Target amount cannot be lower than the amount already saved'
        : 'Savings goal not found'
    });
  }
  return res.status(200).json({ success: true, goal });
};

const contributeToGoal = async (req, res) => {
  const { amount } = req.body;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
    return res.status(400).json({ success: false, message: 'Contribution amount is invalid' });
  }

  const roundedAmount = Math.round(amount * 100) / 100;
  const goal = await SavingsGoal.findOneAndUpdate(
    {
      _id: req.params.goalId,
      userId: req.user.userId,
      $expr: {
        $lte: [
          { $add: ['$savedAmount', roundedAmount] },
          '$targetAmount'
        ]
      }
    },
    {
      $inc: { savedAmount: roundedAmount },
      $push: { contributions: { amount: roundedAmount } }
    },
    { new: true, runValidators: true }
  );

  if (!goal) {
    const exists = await SavingsGoal.exists({
      _id: req.params.goalId,
      userId: req.user.userId
    });
    return res.status(exists ? 400 : 404).json({
      success: false,
      message: exists
        ? 'Contribution exceeds the remaining amount for this goal'
        : 'Savings goal not found'
    });
  }

  return res.status(200).json({ success: true, goal });
};

const deleteGoal = async (req, res) => {
  const goal = await SavingsGoal.findOneAndDelete({
    _id: req.params.goalId,
    userId: req.user.userId
  });
  if (!goal) {
    return res.status(404).json({ success: false, message: 'Savings goal not found' });
  }

  return res.status(200).json({ success: true });
};

module.exports = {
  getBudgets,
  saveBudgets,
  listRecurring,
  createRecurring,
  updateRecurring,
  deleteRecurring,
  completeRecurring,
  listGoals,
  createGoal,
  updateGoal,
  contributeToGoal,
  deleteGoal,
  isValidDate
};
