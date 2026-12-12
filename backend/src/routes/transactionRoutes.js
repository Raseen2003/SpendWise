const express = require('express');
const { body, param, query } = require('express-validator');

const router = express.Router();

const { protect } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validate');

const {
  addTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
  getTransactionSummary
} = require('../controllers/transactionController');

const transactionIdParam = param('transactionId')
  .isString()
  .trim()
  .notEmpty()
  .withMessage('Invalid transaction ID')
  .isLength({ max: 64 })
  .withMessage('Invalid transaction ID');

// All transaction routes require login
router.use(protect);

// POST /api/transactions
router.post(
  '/',
  [
    body('title')
      .optional({ values: 'falsy' })
      .isString()
      .withMessage('Title must be a string')
      .trim()
      .isLength({ max: 120 })
      .withMessage('Title must be 120 characters or fewer'),
    body('amount')
      .exists({ values: 'null' })
      .withMessage('Amount is required')
      .isFloat({ gt: 0, max: 100000000 })
      .withMessage('Amount must be greater than zero and at most 100,000,000'),
    body('type')
      .isIn(['income', 'expense'])
      .withMessage('Type must be either income or expense'),
    body('category')
      .isString()
      .withMessage('Category is required')
      .trim()
      .notEmpty()
      .withMessage('Category is required')
      .isLength({ max: 60 })
      .withMessage('Category must be 60 characters or fewer'),
    body('date')
      .isString()
      .withMessage('Valid date is required')
      .notEmpty()
      .withMessage('Date is required')
      .isISO8601()
      .withMessage('Date must be a valid ISO date'),
    body('note')
      .optional({ values: 'null' })
      .isString()
      .withMessage('Note must be a string')
      .trim()
      .isLength({ max: 500 })
      .withMessage('Note must be 500 characters or fewer')
  ],
  handleValidationErrors,
  addTransaction
);

// GET /api/transactions/summary
router.get(
  '/summary',
  [
    query('startDate').optional().isString().isISO8601().withMessage('Invalid start date'),
    query('endDate').optional().isString().isISO8601().withMessage('Invalid end date')
  ],
  handleValidationErrors,
  getTransactionSummary
);

// GET /api/transactions
router.get(
  '/',
  [
    query('startDate').optional().isString().isISO8601().withMessage('Invalid start date'),
    query('endDate').optional().isString().isISO8601().withMessage('Invalid end date'),
    query('type').optional().isIn(['income', 'expense']).withMessage('Invalid transaction type'),
    query('category').optional().isString().trim().isLength({ max: 60 }).withMessage('Invalid category'),
    query('search').optional().isString().trim().isLength({ max: 100 }).withMessage('Invalid search query'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be at least 1'),
    query('limit').optional().isInt({ min: 1, max: 1000 }).withMessage('Limit must be between 1 and 1000')
  ],
  handleValidationErrors,
  getTransactions
);

// GET /api/transactions/:transactionId
router.get('/:transactionId', [transactionIdParam], handleValidationErrors, getTransactionById);

// PUT /api/transactions/:transactionId
router.put(
  '/:transactionId',
  [
    transactionIdParam,
    body('title')
      .optional()
      .isString()
      .withMessage('Title must be a string')
      .trim()
      .notEmpty()
      .withMessage('Title cannot be empty')
      .isLength({ max: 120 })
      .withMessage('Title must be 120 characters or fewer'),
    body('amount')
      .optional()
      .isFloat({ gt: 0, max: 100000000 })
      .withMessage('Amount must be greater than zero and at most 100,000,000'),
    body('type')
      .optional()
      .isIn(['income', 'expense'])
      .withMessage('Type must be either income or expense'),
    body('category')
      .optional()
      .isString()
      .withMessage('Category must be a string')
      .trim()
      .notEmpty()
      .withMessage('Category cannot be empty')
      .isLength({ max: 60 })
      .withMessage('Category must be 60 characters or fewer'),
    body('date')
      .optional()
      .isString()
      .isISO8601()
      .withMessage('Date must be a valid ISO date'),
    body('note')
      .optional({ nullable: true })
      .isString()
      .withMessage('Note must be a string')
      .trim()
      .isLength({ max: 500 })
      .withMessage('Note must be 500 characters or fewer')
  ],
  handleValidationErrors,
  updateTransaction
);

// DELETE /api/transactions/:transactionId
router.delete('/:transactionId', [transactionIdParam], handleValidationErrors, deleteTransaction);

module.exports = router;
