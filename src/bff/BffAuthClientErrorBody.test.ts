import { BffAuthClient } from './BffAuthClient';
import { BffRequestError } from './BffRequestError';

import type { HttpClient, HttpResponse } from '../http/HttpClient';

const BAD_REQUEST = 400;

const REGISTER_REQUEST = {
  firstName: 'J',
  lastName: 'D',
  username: 'jim',
  email: 'a@b.c',
  password: 'x',
  tenantName: 'Acme',
};

function httpReturning(response: HttpResponse): HttpClient {
  return () => Promise.resolve(response);
}

async function captureError(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
  } catch (error: unknown) {
    return error;
  }
  return null;
}

describe('BffAuthClient error body', () => {
  it('with a 400 validation body, carries the body on the thrown error', async () => {
    const body = { errors: { Username: ['Username may only contain letters, digits and . _ -'] } };
    const client = new BffAuthClient({ http: httpReturning({ status: BAD_REQUEST, ok: false, data: body }) });

    const error = await captureError(() => client.register(REGISTER_REQUEST));

    expect(error).toBeInstanceOf(BffRequestError);
    expect((error as BffRequestError).body).toEqual(body);
    expect((error as BffRequestError).status).toBe(BAD_REQUEST);
  });

  it('with a non-2xx response and no body, sets body to null', async () => {
    const client = new BffAuthClient({ http: httpReturning({ status: BAD_REQUEST, ok: false }) });

    const error = await captureError(() => client.logout());

    expect((error as BffRequestError).body).toBeNull();
  });

  it('with a 200 missing the user, carries the 200 body', async () => {
    const body = { errorCode: 'AUTO_LOGIN_FAILED' };
    const client = new BffAuthClient({ http: httpReturning({ status: 200, ok: true, data: body }) });

    const error = await captureError(() => client.register(REGISTER_REQUEST));

    expect((error as BffRequestError).body).toEqual(body);
    expect((error as BffRequestError).errorCode).toBe('AUTO_LOGIN_FAILED');
  });
});

describe('BffRequestError', () => {
  it('without a body argument, defaults body to null', () => {
    const error = new BffRequestError('x', BAD_REQUEST, null);

    const { body } = error;

    expect(body).toBeNull();
  });
});
