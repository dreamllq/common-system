export default class AuthorizationError extends Error {
  status: number;

  constructor (msg: string) {
    super(msg);
    this.status = 401;
  }
}
