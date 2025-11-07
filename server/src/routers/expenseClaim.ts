import { Router } from 'express'
import {
  createExpenseClaim,
  getExpenseClaims,
  getExpenseClaimById,
  updateExpenseClaimStatus,
  updateExpenseClaim,
  deleteExpenseClaim,
  getExpenseClaimsByReportingManager,
  markExpenseAsPaid
} from '../controllers/expenseClaim'
import { authenticateToken, requireManager } from '../middleware/auth'

const router = Router()

// Create a new expense claim
router.post('/', authenticateToken, createExpenseClaim)

// Get all expense claims with optional filtering
router.get('/', authenticateToken, getExpenseClaims)

// Get expense claims by reporting manager (for approval page)
router.get('/by-reporting-manager', authenticateToken, requireManager, getExpenseClaimsByReportingManager)

// Get a specific expense claim
router.get('/:id', authenticateToken, getExpenseClaimById)

// Update expense claim status (approve/reject/pay) - managers and admins only
router.patch('/:id/status', authenticateToken, requireManager, updateExpenseClaimStatus)

// Mark expense claim as paid and upload bills - managers and admins only
router.post('/:id/mark-paid', authenticateToken, requireManager, markExpenseAsPaid)

// Update expense claim details
router.patch('/:id', authenticateToken, updateExpenseClaim)

// Delete expense claim
router.delete('/:id', authenticateToken, deleteExpenseClaim)

export default router

