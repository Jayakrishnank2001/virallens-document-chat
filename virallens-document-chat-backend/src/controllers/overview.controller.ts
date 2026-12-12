
import type { RequestHandler } from 'express'
import type { AuthenticatedRequest } from '../types/auth.types.js'
import { overviewService } from '../services/overview.service.js'
import { AppError } from '../services/auth.service.js'

function getUserId(req: AuthenticatedRequest): string {
  const userId = req.user?.id

  if (!userId) {
    throw new AppError(401, 'Authentication required.')
  }

  return userId
}

/**
 * GET /api/overview/stats
 * Return dashboard statistics for the authenticated user.
 */
export const getOverviewStats: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const userId = getUserId(req as AuthenticatedRequest)

    const stats = await overviewService.stats(userId)

    res.status(200).json(stats)
  } catch (error) {
    next(error)
  }
}

/**
 * GET /api/overview/recent-documents
 * Return the five most recently uploaded accessible documents.
 */
export const getRecentDocuments: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const userId = getUserId(req as AuthenticatedRequest)

    const documents = await overviewService.recentDocuments(userId)

    res.status(200).json(documents)
  } catch (error) {
    next(error)
  }
}
