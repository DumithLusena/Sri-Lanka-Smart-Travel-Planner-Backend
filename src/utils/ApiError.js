"use strict";

class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }

  static badRequest(message, details) {
    return new ApiError(400, "BAD_REQUEST", message, details);
  }

  static validation(details) {
    return new ApiError(
      422,
      "VALIDATION_ERROR",
      "One or more fields are invalid",
      details,
    );
  }

  static unauthorized(message = "Authentication required") {
    return new ApiError(401, "UNAUTHORIZED", message);
  }

  static forbidden(message = "You do not have access to this resource") {
    return new ApiError(403, "FORBIDDEN", message);
  }

  static notFound(resource = "Resource") {
    return new ApiError(404, "NOT_FOUND", `${resource} not found`);
  }

  static conflict(message, details) {
    return new ApiError(409, "CONFLICT", message, details);
  }

  static versionConflict(current) {
    return new ApiError(
      409,
      "VERSION_CONFLICT",
      "This record was changed on another device. The latest version has been returned.",
      { current },
    );
  }
}

module.exports = ApiError;
