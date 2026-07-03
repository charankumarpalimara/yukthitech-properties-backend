import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const userService = require('../../services/user.service');


exports.getAllUsers = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { users, total, pagination, stats } = await userService.getAllUsers({
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 10,
        type: req.query.type,
        status: req.query.status,
        search: req.query.search
    });

    res.status(200).json({
        success: true,
        count: users.length,
        pagination,
        stats,
        data: users,
        message: "Users fetched successfully"
    });
});


exports.getUserById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const user = await userService.getUserById(req.params.id);

    if (!user) {
        return next(new ErrorResponse(`User not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: user,
        message: "User fetched successfully"
    });
});


exports.updateStatus = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const user = await userService.updateUserStatus(req.params.id, req.body.status);

    if (!user) {
        return next(new ErrorResponse(`User not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: user,
        message: "User status updated successfully"
    });
});

exports.exportUsers = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const cursor = userService.exportUsers({
        type: req.query.type,
        status: req.query.status,
        search: req.query.search
    });

    res.header('Content-Type', 'text/csv');
    res.attachment('users_export.csv');

    // Write Header
    const fields = ['Name', 'Email', 'Mobile', 'Type', 'Status', 'City', 'Created At'];
    res.write(fields.join(',') + '\n');

    // Stream Rows - This handles any amount of data without high memory usage
    for await (const user of cursor) {
        const row = [
            `"${user.name || 'N/A'}"`,
            `"${user.email || 'N/A'}"`,
            `"${user.mobile || 'N/A'}"`,
            `"${user.type || 'N/A'}"`,
            `"${user.status || 'N/A'}"`,
            `"${user.city || 'N/A'}"`,
            `"${user.createdAt ? new Date(user.createdAt).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata'
            }) : 'N/A'}"`
        ];
        res.write(row.join(',') + '\n');
    }

    res.end();
});