// An expected failure, with the HTTP status the handlers answer and a message for people
export class HttpError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string
  ) {
    super(message)
  }
}
