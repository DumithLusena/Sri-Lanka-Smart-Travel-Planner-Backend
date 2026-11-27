"use strict";

const ApiError = require("../utils/ApiError");

function formatIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join(".") || "(root)",
    message: issue.message,
  }));
}

function validate(schemas) {
  return (req, _res, next) => {
    req.valid = req.valid || {};
    for (const source of ["params", "query", "body"]) {
      const schema = schemas[source];
      if (!schema) continue;
      const result = schema.safeParse(req[source] ?? {});
      if (!result.success) {
        return next(ApiError.validation(formatIssues(result.error.issues)));
      }
      req.valid[source] = result.data;
    }
    return next();
  };
}

module.exports = { validate, formatIssues };
