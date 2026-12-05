import { BffAuthClient } from './BffAuthClient';
import { BffRequestError } from './BffRequestError';

import type { HttpClient, HttpResponse } from '../http/HttpClient';

function clientAnswering(response: HttpResponse): BffAuthClient {
  const http: HttpClient = () => Promise.resolve(response);
  return new BffAuthClient({ http });
}

describe('BffAuthClient.getCurrentUser', () => {
  it.each([500, 502, 503])('with a %i from /bff/me, throws a BffRequestError carrying the status', async (status) => {
    const client = clientAnswering({ status, ok: false, data: { errorCode: 'UPSTREAM_DOWN' } });

    const call = client.getCurrentUser();

    await expect(call).rejects.toBeInstanceOf(BffRequestError);
    await expect(call).rejects.toMatchObject({ status, errorCode: 'UPSTREAM_DOWN' });
  });

  it.each([401, 403])('with a %i from /bff/me, returns null', async (status) => {
    const client = clientAnswering({ status, ok: false });

    const user = await client.getCurrentUser();

    expect(user).toBeNull();
  });
});
