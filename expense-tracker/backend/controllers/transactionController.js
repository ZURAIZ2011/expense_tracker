/**
 * controllers/transactionController.js — Mongoose-Backed REST API Controllers
 */

import mongoose from 'mongoose';
import Transaction, { CATEGORY_COLORS } from '../models/Transaction.js';
import { AppError } from '../middleware/errorMiddleware.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertValidObjectId(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(`Invalid transaction ID format: ${id}`, 400);
  }
}

function pickTransactionFields(body = {}) {
  const allowed = ['title', 'amount', 'type', 'category', 'description', 'date'];
  const payload = {};
  for (const key of allowed) {
    if (body[key] !== undefined) {
      payload[key] = body[key];
    }
  }
  return payload;
}

/**
 * POST /api/transactions
 * Insert a new transaction document into MongoDB
 */
export async function createTransaction(req, res, next) {
  try {
    const payload = pickTransactionFields(req.body);
    const created = await Transaction.create(payload);

    res.status(201).json({
      success: true,
      message: 'Transaction created successfully.',
      data: created,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/transactions
 * Retrieve all transactions (supports ?type=, ?category=, ?search=)
 */
export async function getAllTransactions(req, res, next) {
  try {
    const { type, category, search } = req.query;
    const filter = {};

    if (type && String(type).toLowerCase() !== 'all') {
      filter.type = String(type).trim().toLowerCase();
    }

    if (category && String(category).toLowerCase() !== 'all') {
      filter.category = String(category).trim();
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [{ title: regex }, { category: regex }, { description: regex }];
    }

    const list = await Transaction.find(filter).sort({ date: -1, createdAt: -1 }).lean();

    res.status(200).json({
      success: true,
      count: list.length,
      data: list,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/transactions/summary
 * Aggregate total income, total expenses, balance, savings rate, and counts
 */
export async function getFinancialSummary(req, res, next) {
  try {
    const grouped = await Transaction.aggregate([
      {
        $group: {
          _id: '$type',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]);

    let totalIncome = 0;
    let totalExpense = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    for (const row of grouped) {
      if (row._id === 'income') {
        totalIncome = row.total;
        incomeCount = row.count;
      } else if (row._id === 'expense') {
        totalExpense = row.total;
        expenseCount = row.count;
      }
    }

    const balance = Math.round((totalIncome - totalExpense) * 100) / 100;
    const savingsRate = totalIncome > 0 ? Math.round((balance / totalIncome) * 1000) / 10 : 0;

    res.status(200).json({
      success: true,
      data: {
        currency: 'PKR',
        totalIncome,
        totalExpense,
        balance,
        savingsRate,
        incomeCount,
        expenseCount,
        totalCount: incomeCount + expenseCount,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/transactions/analytics
 * Aggregate monthly income/expenses and category-wise expense breakdown
 */
export async function getAnalytics(req, res, next) {
  try {
    const [result] = await Transaction.aggregate([
      {
        $facet: {
          monthly: [
            {
              $group: {
                _id: {
                  year: { $year: '$date' },
                  month: { $month: '$date' },
                },
                income: {
                  $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] },
                },
                expense: {
                  $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] },
                },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            { $limit: 12 },
          ],
          categories: [
            { $match: { type: 'expense' } },
            {
              $group: {
                _id: '$category',
                amount: { $sum: '$amount' },
              },
            },
            { $sort: { amount: -1 } },
          ],
        },
      },
    ]);

    const monthlyRaw = result?.monthly || [];
    const categoriesRaw = result?.categories || [];

    const monthly = monthlyRaw.map((row) => {
      const { year, month } = row._id;
      const monthPadded = String(month).padStart(2, '0');
      return {
        key: `${year}-${monthPadded}`,
        label: `${MONTH_NAMES[month - 1]} ${year}`,
        income: row.income,
        expense: row.expense,
      };
    });

    const totalExpense = categoriesRaw.reduce((sum, c) => sum + c.amount, 0);

    const categoryBreakdown = categoriesRaw.map((row) => ({
      category: row._id,
      amount: row.amount,
      percentage: totalExpense > 0 ? Math.round((row.amount / totalExpense) * 1000) / 10 : 0,
      color: CATEGORY_COLORS[row._id] || CATEGORY_COLORS.Other,
    }));

    res.status(200).json({
      success: true,
      data: {
        currency: 'PKR',
        monthly,
        categoryBreakdown,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/transactions/:id
 * Retrieve a specific transaction by MongoDB ObjectId
 */
export async function getTransactionById(req, res, next) {
  try {
    assertValidObjectId(req.params.id);

    const transaction = await Transaction.findById(req.params.id).lean();
    if (!transaction) {
      throw new AppError('Transaction not found.', 404);
    }

    res.status(200).json({
      success: true,
      data: transaction,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/transactions/:id
 * Update an existing transaction with Mongoose schema validators enforced
 */
export async function updateTransaction(req, res, next) {
  try {
    assertValidObjectId(req.params.id);

    const payload = pickTransactionFields(req.body);
    if (Object.keys(payload).length === 0) {
      throw new AppError('Request body must contain at least one valid field to update.', 400);
    }

    const updated = await Transaction.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });

    if (!updated) {
      throw new AppError('Transaction not found.', 404);
    }

    res.status(200).json({
      success: true,
      message: 'Transaction updated successfully.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/transactions/:id
 * Delete a transaction document from MongoDB
 */
export async function deleteTransaction(req, res, next) {
  try {
    assertValidObjectId(req.params.id);

    const removed = await Transaction.findByIdAndDelete(req.params.id);
    if (!removed) {
      throw new AppError('Transaction not found.', 404);
    }

    res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully.',
      data: removed,
    });
  } catch (err) {
    next(err);
  }
}
