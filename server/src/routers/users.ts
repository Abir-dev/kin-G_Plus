import { Router } from 'express'
import { listUsers, getUserByEmployeeId } from '../controllers/users'
import { authenticateToken } from '../middleware/auth'

const router = Router()

router.get('/', authenticateToken, listUsers)
router.get('/:employeeId', authenticateToken, getUserByEmployeeId)

export default router


