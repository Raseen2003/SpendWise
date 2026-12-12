
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  try {
    let token;

    // Get token from Authorization header
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer ')
    ) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized. Please login.'
      });
    }

    // Verify JWT
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    // Find authenticated user
    const user = await User.findOne({
      userId: decoded.userId,
      isActive: true
    }).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found or account inactive'
      });
    }

    // Attach user to request
    console.log('AUTHENTICATED USER:', {
  database: User.db.name,
  collection: User.collection.name,
  userId: user.userId,
  email: user.email
});
    req.user = user;

    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token'
    });
  }
};

module.exports = { protect };
