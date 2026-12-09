export class ServiceError extends Error {
  status: number;
  field?: string;

  constructor(status: number, message: string, field?: string) {
    super(message);
    this.name = 'ServiceError';
    this.status = status;
    this.field = field;
  }
}
