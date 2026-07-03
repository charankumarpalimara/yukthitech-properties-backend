import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
const adminReportsService = require('../../services/adminReports.service');

exports.getReportsOverview = asyncHandler(async (req: Request, res: Response) => {
    const range = req.query.range || '6months';
    const data = await adminReportsService.getReportsOverview(range);

    res.status(200).json({
        success: true,
        data,
        message: 'Reports overview fetched successfully',
    });
});

exports.exportReports = asyncHandler(async (req: Request, res: Response) => {
    const range = req.query.range || '6months';
    const data = await adminReportsService.getReportsOverview(range);
    const csv = adminReportsService.buildExportCsv(data);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
        'Content-Disposition',
        `attachment; filename=reports_${range}_${new Date().toISOString().split('T')[0]}.csv`
    );
    res.status(200).send(csv);
});
