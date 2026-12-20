export default class InterfaceError extends Error {
  code: number;
  status: number;
  details: Record<string, unknown> | undefined;

  constructor(msg: string, code: number, details?: Record<string, unknown>) {
    super(msg);
    this.code = code;
    this.status = 200;
    this.details = details;
  }
}
