const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const User = require('../models/User');
const { sendPasswordResetEmail } = require('../services/emailService');

const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

const normalizeEmail = (email) => String(email).trim().toLowerCase();

const formatUserResponse = (user) => ({
  userId: user.userId,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  preferences: {
    theme: user.preferences?.theme || 'light'
  }
});

// REGISTER USER
const registerUser = async (req, res) => {
  try {
    const { fullName, email, phone, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Full name, email and password are required'
      });
    }

    const normalizedEmail = normalizeEmail(email);

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const newUser = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
      password: hashedPassword
    });

    return res.status(201).json({
      success: true,
      message: 'Account created successfully',
      user: formatUserResponse(newUser)
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      });
    }

    console.error('Register error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// LOGIN USER
const loginUser = async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error('Login error: JWT_SECRET is not configured');
      return res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }

    const user = await User.findOne({
      email: normalizeEmail(email)
    }).select('+password');

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const token = jwt.sign(
      { userId: user.userId, tokenVersion: user.authTokenVersion || 0 },
      process.env.JWT_SECRET,
      { expiresIn: rememberMe ? '7d' : '1d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const requestPasswordReset = async (req, res) => {
  if (!process.env.RESEND_API_KEY || !process.env.PASSWORD_RESET_FROM) {
    return res.status(503).json({
      success: false,
      message: 'Password reset email is temporarily unavailable. Please try again later.'
    });
  }

  const user = await User.findOne({
    email: normalizeEmail(req.body.email),
    isActive: true
  });

  if (user) {
    const resetToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetTokenHash = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');
    user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
    await user.save();

    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:4200')
      .replace(/\/+$/, '');
    const resetUrl = `${frontendUrl}/forgot-password?token=${encodeURIComponent(resetToken)}`;

    try {
      await sendPasswordResetEmail(user.email, resetUrl);
    } catch (error) {
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpiresAt = undefined;
      await user.save();
      console.error('Password reset email delivery failed:', error.code || error.message);
    }
  }

  return res.status(200).json({
    success: true,
    message: 'If an active account uses that email, password reset instructions will be provided.'
  });
};

const resetPassword = async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isActive: true
    },
    {
      $set: { password: passwordHash },
      $inc: { authTokenVersion: 1 },
      $unset: {
        passwordResetTokenHash: 1,
        passwordResetExpiresAt: 1
      }
    },
    { new: true, runValidators: true }
  );

  if (!user) {
    return res.status(400).json({
      success: false,
      message: 'This password reset link is invalid or has expired. Request a new one.'
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Password updated. You can now sign in with your new password.'
  });
};

// UPDATE PROFILE
const updateProfile = async (req, res) => {
  try {
    const fullName = req.body.fullName.trim();
    const phone = req.body.phone?.trim() || null;

    const user = await User.findOneAndUpdate(
      { userId: req.user.userId, isActive: true },
      { $set: { fullName, phone } },
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: formatUserResponse(user)
    });
  } catch (error) {
    console.error('Profile update error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to update profile'
    });
  }
};

const updateThemePreference = async (req, res) => {
  try {
    const user = await User.findOneAndUpdate(
      { userId: req.user.userId, isActive: true },
      { $set: { 'preferences.theme': req.body.theme } },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    return res.status(200).json({
      success: true,
      preferences: {
        theme: user.preferences?.theme || 'light'
      }
    });
  } catch (error) {
    console.error('Theme preference update error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to save your theme preference'
    });
  }
};

// CHANGE PASSWORD
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must be different from your current password'
      });
    }

    const user = await User.findOne({
      userId: req.user.userId,
      isActive: true
    }).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const isCurrentValid = await bcrypt.compare(currentPassword, user.password);

    if (!isCurrentValid) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    user.authTokenVersion += 1;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully'
    });
  } catch (error) {
    console.error('Change password error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to update password'
    });
  }
};

// DEACTIVATE ACCOUNT
const deactivateAccount = async (req, res) => {
  try {
    const { password } = req.body;

    const user = await User.findOne({
      userId: req.user.userId,
      isActive: true
    }).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      return res.status(401).json({
        success: false,
        message: 'Password is incorrect'
      });
    }

    user.isActive = false;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Account deactivated successfully'
    });
  } catch (error) {
    console.error('Account deactivation error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to deactivate account'
    });
  }
};

module.exports = {
  registerUser,
  loginUser,
  requestPasswordReset,
  resetPassword,
  updateProfile,
  updateThemePreference,
  changePassword,
  deactivateAccount
};
