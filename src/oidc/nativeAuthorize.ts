import type { OidcDiscoveryDocument } from './discovery';
import { createNativePkce, type NativePkce, type PkceCryptoProvider } from './nativePkce';

const DEFAULT_SCOPE = 'openid profile email';

export interface AuthorizeUrlInput {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  scope?: string;
  extraParams?: Record<string, string>;
}

export interface NativeAuthorizeRequestInput {
  discovery: Pick<OidcDiscoveryDocument, 'authorization_endpoint'>;
  clientId: string;
  redirectUri: string;
  scope?: string;
  extraParams?: Record<string, string>;
  crypto?: PkceCryptoProvider;
}

export interface NativeAuthorizeRequest extends NativePkce {
  url: string;
}

function requireValue(name: string, value: string): void {
  if (value === '') {
    throw new Error(`authorize: ${name} is required`);
  }
}

/** Builds an authorization-code + S256 URL on the provider's discovered authorization_endpoint. */
export function buildAuthorizeUrl(input: AuthorizeUrlInput): string {
  requireValue('authorizationEndpoint', input.authorizationEndpoint);
  requireValue('clientId', input.clientId);
  requireValue('redirectUri', input.redirectUri);
  const params: Record<string, string> = {
    ...input.extraParams,
    response_type: 'code',
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    scope: input.scope ?? DEFAULT_SCOPE,
    code_challenge: input.codeChallenge,
    code_challenge_method: 'S256',
    state: input.state,
  };
  const query = Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  const separator = input.authorizationEndpoint.includes('?') ? '&' : '?';
  return `${input.authorizationEndpoint}${separator}${query}`;
}

/** Creates PKCE + state and the authorize URL; keep codeVerifier and state to check the redirect. */
export async function createNativeAuthorizeRequest(input: NativeAuthorizeRequestInput): Promise<NativeAuthorizeRequest> {
  const pkce = await createNativePkce(input.crypto);
  const url = buildAuthorizeUrl({
    authorizationEndpoint: input.discovery.authorization_endpoint,
    clientId: input.clientId,
    redirectUri: input.redirectUri,
    codeChallenge: pkce.codeChallenge,
    state: pkce.state,
    scope: input.scope,
    extraParams: input.extraParams,
  });
  return { ...pkce, url };
}
