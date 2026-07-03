/** Standard API envelope used across admin, website, and vendor routes. */
export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
  count?: number;
  counts?: Record<string, number>;
  pagination?: PaginationMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: string;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface PaginationMeta {
  total: number;
  page: number;
  pages: number;
  limit: number;
}

export interface PaginationQuery {
  page?: string | number;
  limit?: string | number;
  search?: string;
}
