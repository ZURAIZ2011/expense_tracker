/**
 * models/Transaction.js — Mongoose Transaction Schema & Model
 *
 * Collection: transactions
 * Fields: title, amount, type, category, description, date, createdAt, updatedAt
 */

import mongoose from 'mongoose';

export const CATEGORIES = [
  'Food',
  'Shopping',
  'Transport',
  'Education',
  'Entertainment',
  'Healthcare',
  'Bills',
  'Salary',
  'Freelancing',
  'Business',
  'Other',
];

export const VALID_TYPES = ['income', 'expense'];

export const CATEGORY_COLORS = {
  Food: '#f97316',
  Shopping: '#ec4899',
  Transport: '#3b82f6',
  Education: '#8b5cf6',
  Entertainment: '#a855f7',
  Healthcare: '#ef4444',
  Bills: '#eab308',
  Salary: '#10b981',
  Freelancing: '#0d9488',
  Business: '#059669',
  Other: '#64748b',
};

const transactionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      maxlength: [80, 'Title must be 80 characters or fewer.'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required.'],
      min: [0.01, 'Amount must be positive (greater than 0).'],
      max: [999999999, 'Amount exceeds the supported maximum.'],
      validate: {
        validator: (value) => Number.isFinite(value) && value > 0,
        message: 'Amount must be a positive number.',
      },
    },
    type: {
      type: String,
      required: [true, 'Transaction type is required.'],
      enum: {
        values: VALID_TYPES,
        message: 'Type must be either "income" or "expense".',
      },
      lowercase: true,
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required.'],
      enum: {
        values: CATEGORIES,
        message: `Category must be one of: ${CATEGORIES.join(', ')}.`,
      },
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [240, 'Description must be 240 characters or fewer.'],
    },
    date: {
      type: Date,
      required: [true, 'Date is required.'],
      validate: {
        validator: (value) => value instanceof Date && !Number.isNaN(value.getTime()),
        message: 'Date must be a valid date.',
      },
    },
  },
  {
    timestamps: true,
    collection: 'transactions',
    versionKey: false,
  }
);

// Indexes for fast sorting, filtering, and analytics aggregations
transactionSchema.index({ date: -1, createdAt: -1 });
transactionSchema.index({ type: 1, category: 1 });

const Transaction = mongoose.model('Transaction', transactionSchema);

export default Transaction;
