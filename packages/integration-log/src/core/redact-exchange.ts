/**
 * One exchange through the redactor: method, URL, headers, bodies (within a
 * character budget) and the error's text fields.
 */
import type { RedactBudget, Redactor } from './redact';
import type { AttemptError, AttemptRequest, AttemptResponse } from './types';

const MAX_ERROR_MESSAGE = 2000;
const MAX_ERROR_FIELD = 200;

/** Truncate before scanning (twice the stored size), then again after. */
function bounded(redactor: Redactor, value: unknown, max: number): string {
  return redactor.text(String(value).slice(0, max * 2)).slice(0, max);
}

function redactRequest(request: AttemptRequest, redactor: Redactor, budget?: RedactBudget): AttemptRequest {
  return {
    ...(request.method !== undefined ? { method: String(request.method).toUpperCase().slice(0, 16) } : {}),
    ...(request.url !== undefined ? { url: redactor.url(String(request.url)) } : {}),
    ...(request.headers !== undefined ? { headers: redactor.headers(request.headers) } : {}),
    ...(request.body !== undefined ? { body: redactor.value(request.body, budget) } : {}),
  };
}

function redactResponse(response: AttemptResponse, redactor: Redactor, budget?: RedactBudget): AttemptResponse {
  return {
    ...(response.status !== undefined ? { status: response.status } : {}),
    ...(response.headers !== undefined ? { headers: redactor.headers(response.headers) } : {}),
    ...(response.body !== undefined ? { body: redactor.value(response.body, budget) } : {}),
  };
}

function redactError(error: AttemptError, redactor: Redactor): AttemptError {
  return {
    class: bounded(redactor, error.class, MAX_ERROR_FIELD),
    message: bounded(redactor, error.message, MAX_ERROR_MESSAGE),
    ...(error.code !== undefined ? { code: bounded(redactor, error.code, MAX_ERROR_FIELD) } : {}),
  };
}

/** The exchange half of an attempt, redacted. Used by the recorder only. */
export function redactExchange(
  exchange: { request?: AttemptRequest; response?: AttemptResponse; error?: AttemptError },
  redactor: Redactor,
  budget?: RedactBudget,
): { request?: AttemptRequest; response?: AttemptResponse; error?: AttemptError } {
  return {
    ...(exchange.request ? { request: redactRequest(exchange.request, redactor, budget) } : {}),
    ...(exchange.response ? { response: redactResponse(exchange.response, redactor, budget) } : {}),
    ...(exchange.error ? { error: redactError(exchange.error, redactor) } : {}),
  };
}
