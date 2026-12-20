import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logAiFailure } from "./log";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("logAiFailure", () => {
  const message = "private draft";
  const headers = new Headers({ "request-id": "private-id" });
  const body = { error: { message } };

  it.each([
    [new Anthropic.AuthenticationError(401, body, message, headers), "invalid API key"],
    [new Anthropic.PermissionDeniedError(403, body, message, headers), "permission denied"],
    [new Anthropic.RateLimitError(429, body, message, headers), "rate limited"],
    [new Anthropic.APIConnectionError({ message }), "no connection"],
    [new Anthropic.APIConnectionTimeoutError({ message }), "no connection"],
    [new Anthropic.APIError(503, body, message, headers), "API error 503"],
    [new TypeError(message), "TypeError"],
    [message, "UnknownError"],
  ] as const)("logs only the purpose and kind for case %#", (error, kind) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    logAiFailure("dispute", error);
    expect(warn.mock.calls).toEqual([[`[ai] dispute failed: ${kind}`]]);
  });
});
