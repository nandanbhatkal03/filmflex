import type { FieldError, FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';

/**
 * react-hook-form resolver for zod 4.
 *
 * The installed @hookform/resolvers (3.x) only understands zod 3 errors: with
 * zod 4 it throws on invalid input instead of returning field errors. This
 * small resolver replaces it without changing package versions.
 */
export function zodResolver<TFieldValues extends FieldValues>(
  schema: ZodType<TFieldValues, unknown>
): Resolver<TFieldValues> {
  return async (values) => {
    const result = await schema.safeParseAsync(values);
    if (result.success) {
      return { values: result.data, errors: {} };
    }
    const errors: Record<string, FieldError> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.join('.');
      if (!errors[path]) errors[path] = { type: issue.code, message: issue.message };
    }
    return { values: {}, errors: toNested(errors) as FieldErrors<TFieldValues> };
  };
}

/** { "a.b": err } -> { a: { b: err } } as react-hook-form expects. */
type ErrorTree = { [key: string]: ErrorTree | FieldError };
function toNested(flat: Record<string, FieldError>) {
  const out: ErrorTree = {};
  for (const [path, err] of Object.entries(flat)) {
    const keys = path ? path.split('.') : ['root'];
    let node = out;
    keys.slice(0, -1).forEach((k) => {
      node = (node[k] ||= {}) as ErrorTree;
    });
    node[keys[keys.length - 1]] = err;
  }
  return out;
}
