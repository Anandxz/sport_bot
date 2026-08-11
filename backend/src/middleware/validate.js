import { ApiError } from '../utils/ApiError.js';

export function validate(schema) {
  return function validationMiddleware(req, _res, next) {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      const fields = result.error.issues.map((issue) => ({
        field: issue.path.join('.').replace(/^(body|params|query)\.?/, ''),
        message: issue.message,
      }));

      return next(new ApiError(
        422,
        'VALIDATION_ERROR',
        'The request contains invalid fields.',
        { fields },
      ));
    }

    req.validated = result.data;
    return next();
  };
}
