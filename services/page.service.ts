import { getErrorMessage } from '../types/helpers';
const Page = require('../models/page.model');
import ErrorResponse from '../utils/errorResponse';

class PageService {
    // Build query object based on filters
    static buildQuery(filters: Record<string, string | undefined> = {}) {
        const query: Record<string, unknown> = {};
        
        // Default to published pages for public access
        if (filters.status !== undefined) {
            if (filters.status === 'all') {
                // Don't add status filter
            } else {
                query.status = filters.status;
            }
        } else {
            query.status = 'published'; // Default to published for public access
        }
        
        // Type filter
        if (filters.type && filters.type !== 'all') {
            query.type = filters.type;
        }
        
        // Search filter
        if (filters.search) {
            query.$or = [
                { title: { $regex: filters.search, $options: 'i' } },
                { content: { $regex: filters.search, $options: 'i' } },
                { slug: { $regex: filters.search, $options: 'i' } }
            ];
        }
        
        // Text search filter (for full-text search)
        if (filters.textSearch) {
            query.$text = { $search: filters.textSearch };
        }
        
        return query;
    }

    // Get pagination parameters
    static getPaginationParams(query) {
        const page = parseInt(query.page) || 1;
        const limit = parseInt(query.limit) || 10;
        const skip = (page - 1) * limit;
        
        return { page, limit, skip };
    }

    // Execute paginated query
    static async executePaginatedQuery(query, pagination, selectFields = '', populateFields = []) {
        const { skip, limit } = pagination;
        
        let pageQuery = Page.find(query);
        
        // Add field selection
        if (selectFields) {
            pageQuery = pageQuery.select(selectFields);
        }
        
        // Add population
        if (populateFields.length > 0) {
            populateFields.forEach(field => {
                pageQuery = pageQuery.populate(field);
            });
        }
        
        // Add sorting
        pageQuery = pageQuery.sort({ publishedAt: -1 });
        
        // Add pagination
        pageQuery = pageQuery.skip(skip).limit(limit);
        
        const pages = await pageQuery;
        const total = await Page.countDocuments(query);
        
        return {
            pages,
            pagination: {
                current: pagination.page,
                pageSize: limit,
                total,
                pages: Math.ceil(total / limit)
            }
        };
    }

    // Get page by slug with view tracking
    static async getPageBySlugWithTracking(slug, status = 'published') {
        const page = await Page.findOne({ $or: [{ slug }, { fixedType: slug }], status });
        
        if (!page) {
            return null;
        }
        
        // Increment view count
        page.views += 1;
        await page.save();
        
        return page;
    }

    // Validate page type
    static validatePageType(type) {
        const validTypes = ['fixed', 'custom'];
        return validTypes.includes(type);
    }

    // Get all pages with filters
    static async getAllPages(filters = {}, pagination = {}) {
        try {
            // Build query
            const query = this.buildQuery(filters);
            
            // Get pagination parameters
            const paginationParams = this.getPaginationParams(pagination);
            
            // Execute query
            const result = await this.executePaginatedQuery(
                query, 
                paginationParams, 
                'title slug content metaTitle metaDescription metaKeywords publishedAt views'
            );
            
            return {
                success: true,
                data: result.pages,
                pagination: result.pagination
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get pages: ${getErrorMessage(error)}`);
        }
    }

    // Get page by slug
    static async getPageBySlug(slug, status = 'published') {
        try {
            const page = await this.getPageBySlugWithTracking(slug, status);
            
            if (!page) {
                throw new Error('Page not found');
            }
            
            return {
                success: true,
                data: page
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get page: ${getErrorMessage(error)}`);
        }
    }

    // Get fixed pages only
    static async getFixedPages(filters = {}, pagination = {}) {
        try {
            // Build query for fixed pages
            const query = this.buildQuery({ ...filters, type: 'fixed', status: 'published' });
            
            // Get pagination parameters
            const paginationParams = this.getPaginationParams(pagination);
            
            // Execute query
            const result = await this.executePaginatedQuery(
                query, 
                paginationParams, 
                'title slug content metaTitle metaDescription metaKeywords publishedAt views'
            );
            
            return {
                success: true,
                data: result.pages,
                pagination: result.pagination
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get fixed pages: ${getErrorMessage(error)}`);
        }
    }

    // Get pages by type
    static async getPagesByType(type, filters = {}, pagination = {}) {
        try {
            // Validate type
            if (!this.validatePageType(type)) {
                throw new Error('Invalid page type');
            }
            
            // Build query
            const query = this.buildQuery({ ...filters, type, status: 'published' });
            
            // Get pagination parameters
            const paginationParams = this.getPaginationParams(pagination);
            
            // Execute query
            const result = await this.executePaginatedQuery(
                query, 
                paginationParams, 
                'title slug content metaTitle metaDescription metaKeywords publishedAt views'
            );
            
            return {
                success: true,
                data: result.pages,
                pagination: result.pagination
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get pages by type: ${getErrorMessage(error)}`);
        }
    }

    // Get page types list
    static async getPageTypes() {
        try {
            const types = await Page.distinct('type', { status: 'published' });
            
            return {
                success: true,
                data: types
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get page types: ${getErrorMessage(error)}`);
        }
    }

    // Get page list with basic info
    static async getPageList(filters = {}, pagination = {}) {
        try {
            // Build query
            const query = this.buildQuery(filters);
            
            // Get pagination parameters with higher default limit for list view
            const paginationParams = this.getPaginationParams({ ...pagination, limit: 50 });
            
            // Execute query with limited fields for list view
            const result = await this.executePaginatedQuery(
                query, 
                paginationParams, 
                'title slug metaTitle metaDescription publishedAt type views'
            );
            
            return {
                success: true,
                data: result.pages,
                pagination: result.pagination
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get page list: ${getErrorMessage(error)}`);
        }
    }

    // Get all pages with full details
    static async getAllPagesFull(filters = {}, pagination = {}) {
        try {
            // Build query (no default status for internal use)
            const query = this.buildQuery(filters);
            
            // Get pagination parameters
            const paginationParams = this.getPaginationParams(pagination);
            
            // Execute query with all fields and population
            const result = await this.executePaginatedQuery(
                query, 
                paginationParams, 
                '', // No field selection - get all fields
                [
                    { path: 'author', select: 'name email' },
                    { path: 'lastModifiedBy', select: 'name email' }
                ]
            );
            
            // Sort by createdAt for internal use
            result.pages.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            
            return {
                success: true,
                data: result.pages,
                pagination: result.pagination
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get all pages: ${getErrorMessage(error)}`);
        }
    }

    // Get page statistics
    static async getPageStats() {
        try {
            const stats = await Page.aggregate([
                {
                    $match: { status: 'published' }
                },
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        fixed: {
                            $sum: {
                                $cond: [{ $eq: ['$type', 'fixed'] }, 1, 0]
                            }
                        },
                        custom: {
                            $sum: {
                                $cond: [{ $eq: ['$type', 'custom'] }, 1, 0]
                            }
                        },
                        totalViews: { $sum: '$views' }
                    }
                }
            ]);
            
            return {
                success: true,
                data: stats[0] || {
                    total: 0,
                    fixed: 0,
                    custom: 0,
                    totalViews: 0
                }
            };
        } catch (error: unknown) {
            throw new Error(`Failed to get page stats: ${getErrorMessage(error)}`);
        }
    }

    // Search pages
    static async searchPages(searchTerm, filters = {}, pagination = {}) {
        try {
            if (!searchTerm) {
                throw new Error('Search query is required');
            }
            
            // Build query with text search
            const query = this.buildQuery({ ...filters, textSearch: searchTerm, status: 'published' });
            
            // Get pagination parameters
            const paginationParams = this.getPaginationParams(pagination);
            
            // Execute query with text search sorting
            const { skip, limit } = paginationParams;
            
            let pageQuery = Page.find(query)
                .select('title slug content metaTitle metaDescription metaKeywords publishedAt views')
                .sort({ score: { $meta: 'textScore' }, publishedAt: -1 })
                .skip(skip)
                .limit(limit);
            
            const pages = await pageQuery;
            const total = await Page.countDocuments(query);
            
            return {
                success: true,
                data: pages,
                pagination: {
                    current: paginationParams.page,
                    pageSize: limit,
                    total,
                    pages: Math.ceil(total / limit)
                }
            };
        } catch (error: unknown) {
            throw new Error(`Failed to search pages: ${getErrorMessage(error)}`);
        }
    }
}

module.exports = PageService;
