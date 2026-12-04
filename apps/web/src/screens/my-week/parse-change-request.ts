import type { SafeParseSchema } from "../../api/client";
import { FormInputError } from "../../copy/error-message";

// The same shared schema the API checks, so a request the server would refuse is never sent.
export function parseChangeRequest<Request>(
  schema: SafeParseSchema<Request>,
  input: unknown,
): Request {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new FormInputError("Fill in every field. The reason can't be empty.");
  }
  return parsed.data;
}
