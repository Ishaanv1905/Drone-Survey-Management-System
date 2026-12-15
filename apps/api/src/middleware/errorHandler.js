import { AppError, NotFoundError } from "../lib/errors.js";

export function notFoundHandler(req) {
  throw new NotFoundError(`Route not found: ${req.method} ${req.path}`);
}

// Express recognises an error handler by its four parameters, so `next` has to
// stay. Express 5 also sends errors thrown in async route handlers here.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON" });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large" });
  }

  req.log.error({ err }, "Unhandled error");
  res.status(500).json({ error: "Internal server error" });
}
