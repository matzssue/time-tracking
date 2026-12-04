import { errorResponseSchema } from "@time-tracking/shared";

export type SafeParseSchema<Data> = {
  safeParse: (input: unknown) => { success: true; data: Data } | { success: false };
};

type RequestOptions = { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown };

export const SESSION_ENDED_EVENT = "session-ended";

export const CURRENT_USER_PATH = "/me";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    const body: unknown = await response.json();
    return body;
  } catch {
    return null;
  }
}

function unexpectedResponse(response: Response): ApiError {
  return new ApiError(
    "UNEXPECTED_RESPONSE",
    `The server sent an answer the app does not understand (status ${String(response.status)}).`,
    response.status,
  );
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = errorResponseSchema.safeParse(await readJson(response));
  if (!parsed.success) {
    return unexpectedResponse(response);
  }
  const { code, message } = parsed.data.error;
  return new ApiError(code, message, response.status);
}

// Fastify rejects a JSON content-type with an empty body, so body-less requests send neither.
function requestInit({ method = "GET", body }: RequestOptions): RequestInit {
  if (body === undefined) {
    return { method };
  }
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

// The app reloads the current user on this event, which brings back the login screen.
// `/me` itself is how the app finds out it is signed out, so it does not raise the event.
function announceEndedSession(path: string, response: Response): void {
  if (response.status === 401 && path !== CURRENT_USER_PATH) {
    window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
  }
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const response = await fetch(`/api${path}`, requestInit(options));
  if (!response.ok) {
    announceEndedSession(path, response);
    throw await toApiError(response);
  }
  return response;
}

export async function requestData<Data>(
  path: string,
  schema: SafeParseSchema<Data>,
  options: RequestOptions = {},
): Promise<Data> {
  const response = await send(path, options);
  const parsed = schema.safeParse(await readJson(response));
  if (!parsed.success) {
    throw unexpectedResponse(response);
  }
  return parsed.data;
}

export async function requestNoContent(path: string, options: RequestOptions): Promise<void> {
  await send(path, options);
}

export async function requestFile(path: string): Promise<Blob> {
  const response = await send(path, {});
  return response.blob();
}
