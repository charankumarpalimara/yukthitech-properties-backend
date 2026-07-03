/** HTTP error with status code — used by controllers and the global error handler. */
export class ErrorResponse extends Error {
  readonly statusCode: number;

  constructor(message: string | string[], statusCode: number) {
    super(Array.isArray(message) ? message.join(', ') : message);
    this.statusCode = statusCode;
    this.name = 'ErrorResponse';
  }
}

export default ErrorResponse;
