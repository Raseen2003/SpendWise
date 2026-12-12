
const express = require('express');
const { body, validationResult } = require('express-validator');

const {
  registerUser,
  loginUser,
  updateProfile
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// REGISTER API
router.post(
  '/register',

  [
    body('fullName')
      .trim()
      .notEmpty()
      .withMessage('Full name is required')
      .isLength({ min: 3, max: 100 })
      .withMessage('Name must be between 3 and 100 characters'),

    body('email')
      .trim()
      .isEmail()
      .withMessage('Enter a valid email address')
      .normalizeEmail(),

    body('password')
      .isString()
      .isLength({ min: 6 })
      .withMessage('Password must contain at least 6 characters'),

    body('phone')
      .optional({ values: 'falsy' })
      .isString() 
      .withMessage('Phone must be a string')
  ],

  (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    next();
  },

  registerUser
);


// LOGIN API
router.post('/login', loginUser);
// GET LOGGED-IN USER
router.get('/me', protect, (req, res) => {
  res.status(200).json({
    success: true,
    user: {
      userId: req.user.userId,
      fullName: req.user.fullName,
      email: req.user.email,
      phone: req.user.phone
    }
  });
});

router.patch(
  '/me',
  protect,
  [
    body('fullName')
      .trim()
      .notEmpty()
      .withMessage('Full name is required')
      .isLength({ min: 3, max: 100 })
      .withMessage('Name must be between 3 and 100 characters'),
    body('phone')
      .optional({ nullable: true })
      .trim()
      .isLength({ max: 20 })
      .withMessage('Phone number must be 20 characters or fewer')
  ],
  (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    next();
  },
  updateProfile
);
module.exports = router;
