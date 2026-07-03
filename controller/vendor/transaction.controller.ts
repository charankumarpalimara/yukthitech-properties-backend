import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
const transactionService = require('../../services/transaction.service');


exports.GetTransactionHistory = asyncHandler(async (req: Request, res: Response) => {
    const transactions = await transactionService.getTransactions({ userId: req.user.id });
    res.status(200).json({
        success: true,
        data: transactions
    })
})