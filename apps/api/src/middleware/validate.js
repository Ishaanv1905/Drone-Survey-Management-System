import { ValidationError } from "../lib/errors.js";

// Checks the request against Zod schemas and puts the parsed values on
// `req.valid`, e.g. validate({ params: idParamsSchema, body: createDroneSchema }).
export function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};

    for (const [source, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[source] ?? {});
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        }));
        throw new ValidationError(details[0].message, details);
      }
      req.valid[source] = result.data;
    }

    next();
  };
}
