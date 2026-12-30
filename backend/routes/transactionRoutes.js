/**
 * routes/transactionRoutes.js — Transaction REST API Routes
 *
 * NOTE: Static routes (/summary, /analytics) MUST be declared before /:id
 * so Express does not treat them as transaction IDs.
 */

import express from 'express';
import {
  createTransaction,
  getAllTransactions,
  getFinancialSummary,
  getAnalytics,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
} from '../controllers/transactionController.js';

const router = express.Router();

// Analytics & summary routes (registered before /:id)
router.get('/summary', getFinancialSummary);
router.get('/analytics', getAnalytics);

// Collection routes
router.route('/').get(getAllTransactions).post(createTransaction);

// Single-resource routes
router
  .route('/:id')
  .get(getTransactionById)
  .put(updateTransaction)
  .delete(deleteTransaction);

export default router;
