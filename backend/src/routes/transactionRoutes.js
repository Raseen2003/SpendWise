
const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/authMiddleware');

const {
  addTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
  getTransactionSummary
} = require('../controllers/transactionController');

// All transaction routes require login
router.use(protect);

// POST /api/transactions
router.post('/', addTransaction);

// GET /api/transactions/summary
router.get('/summary', getTransactionSummary);

// GET /api/transactions
router.get('/', getTransactions);

// GET /api/transactions/:transactionId
router.get('/:transactionId', getTransactionById);

// PUT /api/transactions/:transactionId
router.put('/:transactionId', updateTransaction);

// DELETE /api/transactions/:transactionId
router.delete('/:transactionId', deleteTransaction);

module.exports = router;
