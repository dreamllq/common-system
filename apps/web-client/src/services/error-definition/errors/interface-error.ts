export default class InterfaceError extends Error {
  code: number;
  status: number;

  constructor(msg: string, code: number) {
    super(msg);
    this.code = code;
    this.status = 200;
  }
}