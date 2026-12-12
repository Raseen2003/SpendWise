const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const contributionSchema = new mongoose.Schema(
  {
    contributionId: {
      type: String,
      default: uuidv4
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    date: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const savingsGoalSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    targetAmount: {
      type: Number,
      required: true,
      min: 1
    },
    savedAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    targetDate: {
      type: String,
      default: null,
      match: /^\d{4}-\d{2}-\d{2}$/
    },
    contributions: {
      type: [contributionSchema],
      default: []
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('SavingsGoal', savingsGoalSchema);
