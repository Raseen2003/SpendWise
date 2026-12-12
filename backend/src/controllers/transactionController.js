
const Transaction = require('../models/Transaction');

// Add a transaction
const addTransaction = async (req, res) => {
  try {
    const { title, amount, type, category, date, note } = req.body;

    if (!amount || !type || !category || !date) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields'
      });
    }

    if (Number(amount) <= 0 || !Number.isFinite(Number(amount))) {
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

    const transaction = await Transaction.create({
      userId: req.user.userId,
      title: typeof title === 'string' && title.trim()
        ? title.trim()
        : `${category} ${type}`,
      amount: Number(amount),
      type,
      category,
      date,
      note: note || ''
    });

    return res.status(201).json({
      success: true,
      message: 'Transaction added successfully',
      transaction
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// Get all transactions with filters
const getTransactions = async (req, res) => {
  try {
    const { startDate, endDate, type, category } = req.query;

    const filter = {
      userId: req.user.userId
    };

    if (startDate || endDate) {
      filter.date = {};

      if (startDate) {
        const start = new Date(startDate);

        if (Number.isNaN(start.getTime())) {
          return res.status(400).json({
            success: false,
            message: 'Invalid start date'
          });
        }

        filter.date.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);

        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({
            success: false,
            message: 'Invalid end date'
          });
        }

        end.setUTCHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    if (type && ['income', 'expense'].includes(type)) {
      filter.type = type;
    }

    if (category) {
      filter.category = category;
    }

    const transactions = await Transaction.find(filter)
      .sort({ date: -1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: transactions.length,
      transactions
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// Get one transaction
const getTransactionById = async (req, res) => {
  try {
    const transaction = await Transaction.findOne({
      transactionId: req.params.transactionId,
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
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// Update transaction
const updateTransaction = async (req, res) => {
  try {
    const allowedFields = [
      'title',
      'amount',
      'type',
      'category',
      'date',
      'note'
    ];

    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    if (updates.amount !== undefined) {
      updates.amount = Number(updates.amount);

      if (!Number.isFinite(updates.amount) || updates.amount <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Amount must be greater than zero'
        });
      }
    }

    if (updates.type && !['income', 'expense'].includes(updates.type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid transaction type'
      });
    }

    const transaction = await Transaction.findOneAndUpdate(
      {
        transactionId: req.params.transactionId,
        userId: req.user.userId
      },
      updates,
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
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// Delete transaction
const deleteTransaction = async (req, res) => {
  try {
    const transaction = await Transaction.findOneAndDelete({
      transactionId: req.params.transactionId,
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
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// Get financial analytics
const getTransactionSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const now = new Date();

    const start = startDate
      ? new Date(startDate)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const end = endDate
      ? new Date(endDate)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start > end
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date range'
      });
    }

    end.setUTCHours(23, 59, 59, 999);

    const transactions = await Transaction.find({
      userId: req.user.userId,
      date: { $gte: start, $lte: end }
    }).sort({ date: 1 });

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
    return res.status(500).json({
      success: false,
      message: error.message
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
