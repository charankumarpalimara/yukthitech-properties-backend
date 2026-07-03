import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
const errorMiddleware = require("../../middleware/errorMiddleware");
const transactionService = require("../../services/transaction.service");

// @desc Get all transactions
// @route GET /api/admin/transactions
// @access Private
exports.getTransactions = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { search, paymentStatus, page, limit, period, startDate, endDate } = req.query;
    const transactions = await transactionService.getTransactions({
        search,
        paymentStatus,
        page,
        limit,
        period,
        startDate,
        endDate,
    });
    res.status(200).json(transactions);
});

// @desc Export transactions as CSV
// @route GET /api/admin/transaction/export
exports.exportTransactions = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { search, paymentStatus, period, startDate, endDate } = req.query;
    const { transactions } = await transactionService.getTransactions({
        search,
        paymentStatus,
        period,
        startDate,
        endDate,
        page: 1,
        limit: 10000,
    });

    const statusLabels = {
        success: 'Completed',
        pending: 'Pending',
        failed: 'Failed',
    };

    const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const csvHeader = 'Transaction ID,Customer Name,Email,Payment Method,Amount (INR),Status,Date\n';
    const csvRows = (transactions || []).map((t) => {
        const date = t.createdAt
            ? new Date(t.createdAt).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
                timeZone: 'Asia/Kolkata',
            })
            : 'N/A';

        return [
            escape(t.transactionId),
            escape(t.userId?.name || 'Unknown'),
            escape(t.userId?.email || 'N/A'),
            escape(t.paymentMethod),
            t.price ?? 0,
            escape(statusLabels[t.paymentStatus] || t.paymentStatus || 'N/A'),
            escape(date),
        ].join(',');
    }).join('\n');

    const csv = csvHeader + csvRows;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
        'Content-Disposition',
        `attachment; filename=transactions_${new Date().toISOString().split('T')[0]}.csv`
    );
    res.status(200).send(csv);
});