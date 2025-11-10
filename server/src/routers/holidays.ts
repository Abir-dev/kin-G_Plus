import { Router } from 'express'
import {
  getHolidays,
  getHolidaysByDateRange,
  getHolidayById,
  createHoliday,
  updateHoliday,
  deleteHoliday
} from '../controllers/holidays'
import { authenticateToken, requireAdmin } from '../middleware/auth'

const router = Router()

// Public routes (authenticated users)
// Get holidays by date range
router.get('/range', authenticateToken, getHolidaysByDateRange)

// Get all holidays
router.get('/', authenticateToken, getHolidays)

// Get a specific holiday by ID
router.get('/:id', authenticateToken, getHolidayById)

// Admin-only routes
// Create a new holiday
router.post('/', authenticateToken, requireAdmin, createHoliday)

// Update holiday
router.patch('/:id', authenticateToken, requireAdmin, updateHoliday)

// Delete holiday
router.delete('/:id', authenticateToken, requireAdmin, deleteHoliday)

export default router
