const BASE64_URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VERIFIER_BYTES = 32;
const STATE_BYTES = 16;
const SIX_BIT_MASK = 0x3f;
const BYTE_BITS = 8;
const SEXTET_BITS = 6;

/** Random bytes and SHA-256 for PKCE; inject expo-crypto on Hermes, defaults to Web Crypto. */
export interface PkceCryptoProvider {
  getRandomBytes: (size: number) => Uint8Array;
  sha256: (input: string) => Promise<Uint8Array | ArrayBuffer>;
}

export interface NativePkce {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  state: string;
}

/** Base64-URL encodes bytes without padding and without btoa or Buffer. */
export function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << BYTE_BITS) | byte;
    bits += BYTE_BITS;
    while (bits >= SEXTET_BITS) {
      bits -= SEXTET_BITS;
      out += BASE64_URL_ALPHABET.charAt((buffer >> bits) & SIX_BIT_MASK);
    }
  }
  if (bits > 0) {
    out += BASE64_URL_ALPHABET.charAt((buffer << (SEXTET_BITS - bits)) & SIX_BIT_MASK);
  }
  return out;
}

function webCryptoProvider(): PkceCryptoProvider {
  const webCrypto = (globalThis as { crypto?: Crypto }).crypto;
  if (webCrypto?.subtle === undefined) {
    throw new Error('pkce: no Web Crypto on this runtime; pass a PkceCryptoProvider (for example backed by expo-crypto)');
  }
  return {
    getRandomBytes: (size: number): Uint8Array => webCrypto.getRandomValues(new Uint8Array(size)),
    sha256: (input: string): Promise<ArrayBuffer> => webCrypto.subtle.digest('SHA-256', new TextEncoder().encode(input)),
  };
}

/** Creates an S256 PKCE pair plus an independent random state for a native code flow. */
export async function createNativePkce(provider?: PkceCryptoProvider): Promise<NativePkce> {
  const crypto = provider ?? webCryptoProvider();
  const codeVerifier = base64UrlEncodeBytes(crypto.getRandomBytes(VERIFIER_BYTES));
  const state = base64UrlEncodeBytes(crypto.getRandomBytes(STATE_BYTES));
  const digest = await crypto.sha256(codeVerifier);
  const codeChallenge = base64UrlEncodeBytes(digest instanceof Uint8Array ? digest : new Uint8Array(digest));
  return { codeVerifier, codeChallenge, codeChallengeMethod: 'S256', state };
}
