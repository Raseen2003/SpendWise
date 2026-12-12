const express = require('express');
const { body, param, query } = require('express-validator');

const {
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
  deleteGoal
} = require('../controllers/financeController');
const { protect } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validate');

const router = express.Router();

router.get(
  '/budgets',
  protect,
  [query('month').isString().matches(/^\d{4}-(0[1-9]|1[0-2])$/)],
  handleValidationErrors,
  getBudgets
);
router.put(
  '/budgets',
  protect,
  [
    body('month').isString().matches(/^\d{4}-(0[1-9]|1[0-2])$/),
    body('categories').isObject({ values: true })
  ],
  handleValidationErrors,
  saveBudgets
);

router.get('/recurring', protect, listRecurring);
router.post(
  '/recurring',
  protect,
  [
    body('title').isString().trim().isLength({ min: 1, max: 120 }),
    body('amount').isFloat({ gt: 0, max: 1000000000 }).toFloat(),
    body('type').isIn(['income', 'expense']),
    body('category').isString().trim().isLength({ min: 1, max: 50 }),
    body('frequency').isIn(['weekly', 'monthly']),
    body('nextDueDate').isString().matches(/^\d{4}-\d{2}-\d{2}$/),
    body('autoLog').isBoolean().toBoolean()
  ],
  handleValidationErrors,
  createRecurring
);
router.patch(
  '/recurring/:recurringId',
  protect,
  [
    param('recurringId').isMongoId(),
    body('title').optional().isString().trim().isLength({ min: 1, max: 120 }),
    body('amount').optional().isFloat({ gt: 0, max: 1000000000 }).toFloat(),
    body('type').optional().isIn(['income', 'expense']),
    body('category').optional().isString().trim().isLength({ min: 1, max: 50 }),
    body('frequency').optional().isIn(['weekly', 'monthly']),
    body('autoLog').optional().isBoolean().toBoolean(),
    body('isActive').optional().isBoolean().toBoolean()
  ],
  handleValidationErrors,
  updateRecurring
);
router.delete(
  '/recurring/:recurringId',
  protect,
  [param('recurringId').isMongoId()],
  handleValidationErrors,
  deleteRecurring
);
router.post(
  '/recurring/:recurringId/complete',
  protect,
  [param('recurringId').isMongoId()],
  handleValidationErrors,
  completeRecurring
);

router.get('/goals', protect, listGoals);
router.post(
  '/goals',
  protect,
  [
    body('name').isString().trim().isLength({ min: 1, max: 80 }),
    body('targetAmount').isFloat({ min: 1, max: 1000000000 }).toFloat(),
    body('targetDate').optional({ values: 'falsy' }).isString().matches(/^\d{4}-\d{2}-\d{2}$/)
  ],
  handleValidationErrors,
  createGoal
);
router.patch(
  '/goals/:goalId',
  protect,
  [
    param('goalId').isMongoId(),
    body('name').optional().isString().trim().isLength({ min: 1, max: 80 }),
    body('targetAmount').optional().isFloat({ min: 1, max: 1000000000 }).toFloat(),
    body('targetDate').optional({ nullable: true }).isString().matches(/^\d{4}-\d{2}-\d{2}$/)
  ],
  handleValidationErrors,
  updateGoal
);
router.post(
  '/goals/:goalId/contributions',
  protect,
  [
    param('goalId').isMongoId(),
    body('amount').isFloat({ gt: 0, max: 1000000000 }).toFloat()
  ],
  handleValidationErrors,
  contributeToGoal
);
router.delete(
  '/goals/:goalId',
  protect,
  [param('goalId').isMongoId()],
  handleValidationErrors,
  deleteGoal
);

module.exports = router;
