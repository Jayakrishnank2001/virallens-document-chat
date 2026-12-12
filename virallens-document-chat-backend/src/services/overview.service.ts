
import mongoose, { Types, type QueryFilter } from 'mongoose'
import DocumentModel, {
    type DocumentEntity,
    type DocumentStatus,
} from '../models/document.model.js'
import { ConversationModel } from '../models/conversation.model.js'
import { MessageModel } from '../models/message.model.js'
import { AppError } from './auth.service.js'

export interface OverviewStats {
    documents: number
    pages: number
    processedPercent: number
    conversations: number
    questionsAnswered: number
}

export interface RecentDocument {
    id: string
    name: string
    pages: number
    daysAgo: number
    status: DocumentStatus
}

export class OverviewService {
    /**
     * Documents visible to the authenticated user:
     * - Documents uploaded by the user.
     * - Shared documents where userId is null.
     */
    private documentScope(userId: string): QueryFilter<DocumentEntity> {
        if (!mongoose.isValidObjectId(userId)) {
            throw new AppError(401, "Invalid user.");
        }

        return {
            $or: [
                { userId: null },
                { userId: new Types.ObjectId(userId) },
            ],
        }
    }

    /**
     * Dashboard statistics for the authenticated user.
     */
    async stats(userId: string): Promise<OverviewStats> {
        const scope = this.documentScope(userId)
        const userObjectId = new Types.ObjectId(userId)

        // Count all accessible documents.
        const total = await DocumentModel.countDocuments(scope)

        // Count accessible documents that have completed processing.
        const completed = await DocumentModel.countDocuments({
            ...scope,
            status: 'completed',
        })

        // Sum the page counts of completed documents.
        const completedDocs = await DocumentModel.find(
            {
                ...scope,
                status: 'completed',
            },
            {
                pageCount: 1,
            },
        ).exec()

        const pages = completedDocs.reduce(
            (sum, doc) => sum + (doc.pageCount ?? 0),
            0,
        )

        // Find only this user's conversations.
        const conversations = await ConversationModel.find(
            { userId: userObjectId },
            { _id: 1 },
        ).lean()

        const conversationIds = conversations.map(
            (conversation) => conversation._id,
        )

        // Count assistant messages belonging to those conversations.
        const questionsAnswered = conversationIds.length
            ? await MessageModel.countDocuments({
                conversationId: { $in: conversationIds },
                role: 'assistant',
            })
            : 0

        return {
            documents: total,
            pages,
            processedPercent: total
                ? Math.round((completed / total) * 100)
                : 0,
            conversations: conversationIds.length,
            questionsAnswered,
        }
    }

    /**
     * Retrieve the five most recently uploaded accessible documents.
     */
    async recentDocuments(userId: string): Promise<RecentDocument[]> {
        const docs = await DocumentModel.find(this.documentScope(userId))
            .sort({ uploadedAt: -1 })
            .limit(5)
            .exec()

        return docs.map((doc) => ({
            id: doc._id.toString(),
            name: doc.fileName,
            pages: doc.pageCount,
            daysAgo: Math.max(
                0,
                Math.floor(
                    (Date.now() - doc.uploadedAt.getTime()) / 86_400_000,
                ),
            ),
            status: doc.status,
        }))
    }
}

export const overviewService = new OverviewService()
