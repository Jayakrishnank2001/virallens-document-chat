
import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.middleware.js'
import {
  getOverviewStats,
  getRecentDocuments,
} from '../controllers/overview.controller.js'

const router = Router()

// All overview endpoints require authentication.
router.use(authMiddleware)

router.get('/stats', getOverviewStats)
router.get('/recent-documents', getRecentDocuments)

export default router
