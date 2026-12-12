const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { body } = require('express-validator');

const {
  registerUser,
  loginUser,
  requestPasswordReset,
  resetPassword,
  updateProfile,
  updateThemePreference,
  changePassword,
  deactivateAccount
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validate');

const router = express.Router();

const authAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in 15 minutes.'
  }
});

// REGISTER API
router.post(
  '/register',
  authAttemptLimiter,
  [
    body('fullName')
      .isString()
      .withMessage('Full name must be a string')
      .trim()
      .notEmpty()
      .withMessage('Full name is required')
      .isLength({ min: 3, max: 100 })
      .withMessage('Name must be between 3 and 100 characters'),

    body('email')
      .isString()
      .withMessage('Email must be a string')
      .trim()
      .isLength({ max: 254 })
      .withMessage('Email address is too long')
      .isEmail()
      .withMessage('Enter a valid email address'),

    body('password')
      .isString()
      .withMessage('Password must be a string')
      .isLength({ min: 6, max: 72 })
      .withMessage('Password must be between 6 and 72 characters'),

    body('phone')
      .optional({ values: 'falsy' })
      .isString()
      .withMessage('Phone must be a string')
      .trim()
      .isLength({ max: 20 })
      .withMessage('Phone number must be 20 characters or fewer')
  ],
  handleValidationErrors,
  registerUser
);

// LOGIN API
router.post(
  '/login',
  authAttemptLimiter,
  [
    body('email')
      .isString()
      .withMessage('Email is required')
      .trim()
      .isLength({ max: 254 })
      .withMessage('Email address is too long')
      .isEmail()
      .withMessage('Enter a valid email address'),

    body('password')
      .isString()
      .withMessage('Password is required')
      .notEmpty()
      .withMessage('Password is required')
      .isLength({ max: 128 })
      .withMessage('Password is too long'),

    body('rememberMe')
      .optional()
      .isBoolean()
      .withMessage('rememberMe must be a boolean')
  ],
  handleValidationErrors,
  loginUser
);

router.post(
  '/forgot-password',
  authAttemptLimiter,
  [
    body('email')
      .isString()
      .withMessage('Email is required')
      .trim()
      .isLength({ max: 254 })
      .isEmail()
      .withMessage('Enter a valid email address')
  ],
  handleValidationErrors,
  requestPasswordReset
);

router.post(
  '/reset-password',
  authAttemptLimiter,
  [
    body('token')
      .isString()
      .isLength({ min: 64, max: 64 })
      .isHexadecimal()
      .withMessage('Reset token is invalid'),
    body('password')
      .isString()
      .isLength({ min: 6, max: 72 })
      .withMessage('Password must be between 6 and 72 characters')
  ],
  handleValidationErrors,
  resetPassword
);

// GET LOGGED-IN USER
router.get('/me', protect, (req, res) => {
  res.status(200).json({
    success: true,
    user: {
      userId: req.user.userId,
      fullName: req.user.fullName,
      email: req.user.email,
      phone: req.user.phone,
      preferences: {
        theme: req.user.preferences?.theme || 'light'
      }
    }
  });
});

// UPDATE LOGGED-IN USER PROFILE
router.patch(
  '/me',
  protect,
  [
    body('fullName')
      .isString()
      .withMessage('Full name must be a string')
      .trim()
      .notEmpty()
      .withMessage('Full name is required')
      .isLength({ min: 3, max: 100 })
      .withMessage('Name must be between 3 and 100 characters'),
    body('phone')
      .optional({ nullable: true })
      .isString()
      .withMessage('Phone must be a string')
      .trim()
      .isLength({ max: 20 })
      .withMessage('Phone number must be 20 characters or fewer')
  ],
  handleValidationErrors,
  updateProfile
);

router.patch(
  '/me/preferences',
  protect,
  [
    body('theme')
      .isIn(['light', 'dark'])
      .withMessage('Theme must be light or dark')
  ],
  handleValidationErrors,
  updateThemePreference
);

// CHANGE PASSWORD
router.post(
  '/change-password',
  protect,
  [
    body('currentPassword')
      .isString()
      .notEmpty()
      .withMessage('Current password is required')
      .isLength({ max: 128 }),
    body('newPassword')
      .isString()
      .isLength({ min: 6, max: 72 })
      .withMessage('New password must be between 6 and 72 characters')
  ],
  handleValidationErrors,
  changePassword
);

// DEACTIVATE ACCOUNT
router.delete(
  '/me',
  protect,
  [
    body('password')
      .isString()
      .notEmpty()
      .withMessage('Password is required to deactivate account')
      .isLength({ max: 128 })
  ],
  handleValidationErrors,
  deactivateAccount
);

module.exports = router;
