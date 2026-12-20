const Transaction = require('../models/Transaction');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseValidDate = (value) => {
  if (typeof value !== 'string') {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Add a transaction
const addTransaction = async (req, res) => {
  try {
    const { title, amount, type, category, date, note } = req.body;

    if (amount === undefined || amount === null || !type || !category || !date) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields'
      });
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 100000000) {
      return res.status(400).json({
        success: false,
        message: 'Amount must be greater than zero'
      });
    }

    if (!['income', 'expense'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid transaction type'
      });
    }

    if (typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Category is required'
      });
    }

    const parsedDate = parseValidDate(date);
    if (!parsedDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid transaction date'
      });
    }

    const cleanCategory = category.trim();
    const cleanTitle = typeof title === 'string' && title.trim()
      ? title.trim()
      : `${cleanCategory} ${type}`;
    const cleanNote = typeof note === 'string' ? note.trim() : '';

    const transaction = await Transaction.create({
      userId: req.user.userId,
      title: cleanTitle,
      amount: numericAmount,
      type,
      category: cleanCategory,
      date: parsedDate,
      note: cleanNote
    });

    return res.status(201).json({
      success: true,
      message: 'Transaction added successfully',
      transaction
    });
  } catch (error) {
    console.error('Add transaction error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to add transaction'
    });
  }
};

// Get all transactions with strict-typed filters and optional pagination
const getTransactions = async (req, res) => {
  try {
    const { startDate, endDate, type, category, search, page, limit } = req.query;

    const filter = {
      userId: req.user.userId
    };

    if (startDate || endDate) {
      filter.date = {};

      if (startDate) {
        const start = parseValidDate(startDate);
        if (!start) {
          return res.status(400).json({
            success: false,
            message: 'Invalid start date'
          });
        }
        filter.date.$gte = start;
      }

      if (endDate) {
        const end = parseValidDate(endDate);
        if (!end) {
          return res.status(400).json({
            success: false,
            message: 'Invalid end date'
          });
        }
        if (typeof endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
          end.setUTCHours(23, 59, 59, 999);
        }
        filter.date.$lte = end;
      }

      if (filter.date.$gte && filter.date.$lte && filter.date.$gte > filter.date.$lte) {
        return res.status(400).json({
          success: false,
          message: 'Start date cannot be after end date'
        });
      }
    }

    if (typeof type === 'string' && ['income', 'expense'].includes(type)) {
      filter.type = type;
    }

    if (typeof category === 'string' && category.trim()) {
      filter.category = category.trim();
    }

    if (typeof search === 'string' && search.trim()) {
      const pattern = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { title: pattern },
        { category: pattern },
        { note: pattern }
      ];
    }

    const parsedLimit = limit ? Math.min(Math.max(Number.parseInt(limit, 10) || 100, 1), 1000) : 1000;
    const parsedPage = page ? Math.max(Number.parseInt(page, 10) || 1, 1) : 1;
    const skip = (parsedPage - 1) * parsedLimit;

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .select('transactionId title amount type category date note -_id')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .lean(),
      Transaction.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      count: transactions.length,
      total,
      page: parsedPage,
      limit: parsedLimit,
      transactions
    });
  } catch (error) {
    console.error('Get transactions error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch transactions'
    });
  }
};

// Get one transaction
const getTransactionById = async (req, res) => {
  try {
    const transaction = await Transaction.findOne({
      transactionId: String(req.params.transactionId),
      userId: req.user.userId
    });

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
    }

    return res.status(200).json({
      success: true,
      transaction
    });
  } catch (error) {
    console.error('Get transaction by ID error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch transaction'
    });
  }
};

// Update transaction
const updateTransaction = async (req, res) => {
  try {
    const updates = {};

    if (req.body.title !== undefined) {
      if (typeof req.body.title !== 'string' || !req.body.title.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Title cannot be empty'
        });
      }
      updates.title = req.body.title.trim();
    }

    if (req.body.amount !== undefined) {
      const amount = Number(req.body.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
        return res.status(400).json({
          success: false,
          message: 'Amount must be greater than zero'
        });
      }
      updates.amount = amount;
    }

    if (req.body.type !== undefined) {
      if (!['income', 'expense'].includes(req.body.type)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid transaction type'
        });
      }
      updates.type = req.body.type;
    }

    if (req.body.category !== undefined) {
      if (typeof req.body.category !== 'string' || !req.body.category.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Category cannot be empty'
        });
      }
      updates.category = req.body.category.trim();
    }

    if (req.body.date !== undefined) {
      const parsedDate = parseValidDate(req.body.date);
      if (!parsedDate) {
        return res.status(400).json({
          success: false,
          message: 'Invalid transaction date'
        });
      }
      updates.date = parsedDate;
    }

    if (req.body.note !== undefined) {
      updates.note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields provided for update'
      });
    }

    const transaction = await Transaction.findOneAndUpdate(
      {
        transactionId: String(req.params.transactionId),
        userId: req.user.userId
      },
      { $set: updates },
      {
        new: true,
        runValidators: true
      }
    );

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Transaction updated successfully',
      transaction
    });
  } catch (error) {
    console.error('Update transaction error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to update transaction'
    });
  }
};

// Delete transaction
const deleteTransaction = async (req, res) => {
  try {
    const transaction = await Transaction.findOneAndDelete({
      transactionId: String(req.params.transactionId),
      userId: req.user.userId
    });

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully'
    });
  } catch (error) {
    console.error('Delete transaction error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to delete transaction'
    });
  }
};

// Get financial analytics
const getTransactionSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const now = new Date();

    const start = startDate
      ? parseValidDate(startDate)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const end = endDate
      ? parseValidDate(endDate)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

    if (!start || !end) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date range'
      });
    }

    if (!endDate || (typeof endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
      end.setUTCHours(23, 59, 59, 999);
    }

    if (start > end) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date range'
      });
    }

    const transactions = await Transaction.find({
      userId: req.user.userId,
      date: { $gte: start, $lte: end }
    }).sort({ date: 1 }).lean();

    let totalIncome = 0;
    let totalExpenses = 0;

    const categoryTotals = {};
    const dailyTotals = {};

    transactions.forEach((transaction) => {
      const amount = transaction.amount;

      if (transaction.type === 'income') {
        totalIncome += amount;
      } else {
        totalExpenses += amount;

        categoryTotals[transaction.category] =
          (categoryTotals[transaction.category] || 0) + amount;

        const day = transaction.date.toISOString().split('T')[0];
        dailyTotals[day] = (dailyTotals[day] || 0) + amount;
      }
    });

    const categoryBreakdown = Object.entries(categoryTotals).map(
      ([category, amount]) => ({ category, amount })
    );

    const dailyBreakdown = Object.entries(dailyTotals).map(
      ([date, amount]) => ({ date, amount })
    );

    return res.status(200).json({
      success: true,
      summary: {
        totalIncome,
        totalExpenses,
        balance: totalIncome - totalExpenses,
        savings: totalIncome - totalExpenses,
        categoryBreakdown,
        dailyBreakdown,
        transactionCount: transactions.length
      }
    });
  } catch (error) {
    console.error('Summary error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to generate financial summary'
    });
  }
};

module.exports = {
  addTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
  getTransactionSummary
};
