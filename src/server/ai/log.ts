import {
  APIConnectionError, APIError, AuthenticationError, PermissionDeniedError, RateLimitError,
} from "@anthropic-ai/sdk/core/error";

export function logAiFailure(purpose: string, error: unknown) {
  // SDK messages and request details can contain private input.
  let kind: string;
  if (error instanceof AuthenticationError) kind = "invalid API key";
  else if (error instanceof PermissionDeniedError) kind = "permission denied";
  else if (error instanceof RateLimitError) kind = "rate limited";
  else if (error instanceof APIConnectionError) kind = "no connection";
  else if (error instanceof APIError) kind = `API error ${error.status}`;
  else kind = error instanceof Error ? error.name : "UnknownError";
  console.warn(`[ai] ${purpose} failed: ${kind}`);
}
