import type { HttpResponse } from '../http/HttpClient';
import { BffRequestError, readBffErrorCode } from './BffRequestError';

const HTTP_SERVER_ERROR = 500;

/** Throws a `BffRequestError` when the BFF answered with a 5xx; any other status returns. */
export function throwOnServerError(response: HttpResponse, label: string): void {
  if (response.status >= HTTP_SERVER_ERROR) {
    const { status, data } = response;
    throw new BffRequestError(`${label} failed with status ${String(status)}`, status, readBffErrorCode(data), data);
  }
}
