import { buildAuthorizeUrl, createNativeAuthorizeRequest } from './nativeAuthorize';
import type { PkceCryptoProvider } from './nativePkce';

const ENDPOINT = 'https://id.example.test/any/vendor/path/authorize';
const BASE = { clientId: 'native-app', redirectUri: 'app.example://callback' };

function countingProvider(): PkceCryptoProvider {
  let call = 0;
  return {
    getRandomBytes: (size: number) => { call += 1; return new Uint8Array(size).fill(call); },
    sha256: () => Promise.resolve(new Uint8Array(32).fill(9)),
  };
}

describe('buildAuthorizeUrl', () => {
  it('with a discovery authorization_endpoint, uses it verbatim as the URL base', () => {
    const input = { ...BASE, authorizationEndpoint: ENDPOINT, codeChallenge: 'c', state: 's' };

    const url = new URL(buildAuthorizeUrl(input));

    expect(`${url.origin}${url.pathname}`).toBe(ENDPOINT);
  });

  it('with the default scope, sends the code-flow S256 params', () => {
    const input = { ...BASE, authorizationEndpoint: ENDPOINT, codeChallenge: 'chal', state: 'st' };

    const params = Object.fromEntries(new URL(buildAuthorizeUrl(input)).searchParams);

    expect(params).toEqual({
      response_type: 'code', client_id: 'native-app', redirect_uri: 'app.example://callback',
      scope: 'openid profile email', code_challenge: 'chal', code_challenge_method: 'S256', state: 'st',
    });
  });

  it('with an endpoint that already has a query and extra params, appends with & and keeps both', () => {
    const input = { ...BASE, authorizationEndpoint: `${ENDPOINT}?tenant=t1`, codeChallenge: 'c', state: 's', scope: 'openid', extraParams: { prompt: 'login' } };

    const params = new URL(buildAuthorizeUrl(input)).searchParams;

    expect([params.get('tenant'), params.get('scope'), params.get('prompt')]).toEqual(['t1', 'openid', 'login']);
  });

  it('with an empty authorization endpoint, throws', () => {
    const input = { ...BASE, authorizationEndpoint: '', codeChallenge: 'c', state: 's' };

    const act = (): string => buildAuthorizeUrl(input);

    expect(act).toThrow('authorizationEndpoint');
  });

  it('with an empty client id or redirect uri, throws', () => {
    const input = { clientId: '', redirectUri: '', authorizationEndpoint: ENDPOINT, codeChallenge: 'c', state: 's' };

    const act = (): string => buildAuthorizeUrl(input);

    expect(act).toThrow('clientId');
  });
});

describe('createNativeAuthorizeRequest', () => {
  it('with a discovery document and provider, returns url, verifier and a state that differs from the verifier', async () => {
    const discovery = { authorization_endpoint: ENDPOINT };

    const request = await createNativeAuthorizeRequest({ ...BASE, discovery, crypto: countingProvider() });

    const params = new URL(request.url).searchParams;
    expect({
      state: params.get('state') === request.state, challenge: params.get('code_challenge') === request.codeChallenge,
      separate: request.state !== request.codeVerifier, verifierInUrl: request.url.includes(request.codeVerifier),
    }).toEqual({ state: true, challenge: true, separate: true, verifierInUrl: false });
  });
});
