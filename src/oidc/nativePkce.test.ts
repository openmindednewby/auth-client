import { createHash } from 'crypto';

import { base64UrlEncodeBytes, createNativePkce, type PkceCryptoProvider } from './nativePkce';

const RFC_VERIFIER_BYTES = [
  116, 24, 223, 180, 151, 153, 224, 37, 79, 250, 96, 125, 216, 173, 187, 186,
  22, 212, 37, 77, 105, 214, 191, 240, 91, 88, 5, 88, 83, 132, 141, 121,
];
const RFC_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const RFC_CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
const STATE_BYTES = 16;

function nodeSha256(input: string): Promise<Uint8Array> {
  return Promise.resolve(new Uint8Array(createHash('sha256').update(input, 'utf8').digest()));
}

function fixedProvider(sequence: number[][]): PkceCryptoProvider & { sizes: number[] } {
  const sizes: number[] = [];
  return {
    sizes,
    getRandomBytes: (size: number): Uint8Array => {
      sizes.push(size);
      return Uint8Array.from(sequence[sizes.length - 1] ?? new Array<number>(size).fill(7));
    },
    sha256: nodeSha256,
  };
}

describe('base64UrlEncodeBytes', () => {
  it('with the RFC 7636 appendix B bytes, returns the RFC verifier without padding', () => {
    const bytes = Uint8Array.from(RFC_VERIFIER_BYTES);

    const encoded = base64UrlEncodeBytes(bytes);

    expect(encoded).toBe(RFC_VERIFIER);
  });

  it('with bytes that map to + and / and need padding, returns - and _ and no =', () => {
    const bytes = Uint8Array.from([251, 255, 191, 255]);

    const encoded = base64UrlEncodeBytes(bytes);

    expect(encoded).toBe('-_-__w');
  });
});

describe('createNativePkce', () => {
  it('with the RFC 7636 appendix B verifier bytes, returns the RFC S256 challenge', async () => {
    const provider = fixedProvider([RFC_VERIFIER_BYTES]);

    const pkce = await createNativePkce(provider);

    expect(pkce).toMatchObject({ codeVerifier: RFC_VERIFIER, codeChallenge: RFC_CHALLENGE, codeChallengeMethod: 'S256' });
  });

  it('with an injected provider, draws the state from its own random bytes, separate from the verifier', async () => {
    const provider = fixedProvider([RFC_VERIFIER_BYTES, new Array<number>(STATE_BYTES).fill(1)]);

    const pkce = await createNativePkce(provider);

    expect({ sizes: provider.sizes, state: pkce.state, differs: pkce.state !== pkce.codeVerifier })
      .toEqual({ sizes: [32, STATE_BYTES], state: 'AQEBAQEBAQEBAQEBAQEBAQ', differs: true });
  });

  it('with no global crypto and an injected provider, still returns a pair (Hermes path)', async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    const provider = fixedProvider([RFC_VERIFIER_BYTES]);

    const pkce = await createNativePkce(provider).finally(() => {
      if (original !== undefined) { Object.defineProperty(globalThis, 'crypto', original); }
    });

    expect(pkce.codeChallenge).toBe(RFC_CHALLENGE);
  });

  it('with no provider and no global crypto, rejects naming the provider to inject', async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });

    const result = createNativePkce().finally(() => {
      if (original !== undefined) { Object.defineProperty(globalThis, 'crypto', original); }
    });

    await expect(result).rejects.toThrow('PkceCryptoProvider');
  });

  it('with no provider and the platform Web Crypto, returns a 43-char verifier whose challenge matches', async () => {
    const pkce = await createNativePkce();

    const expected = base64UrlEncodeBytes(await nodeSha256(pkce.codeVerifier));

    expect({ length: pkce.codeVerifier.length, challenge: pkce.codeChallenge }).toEqual({ length: 43, challenge: expected });
  });

  it('with a provider whose sha256 returns an ArrayBuffer, encodes it the same as bytes', async () => {
    const provider: PkceCryptoProvider = {
      getRandomBytes: () => Uint8Array.from(RFC_VERIFIER_BYTES),
      sha256: async (input: string) => (await nodeSha256(input)).slice().buffer,
    };

    const pkce = await createNativePkce(provider);

    expect(pkce.codeChallenge).toBe(RFC_CHALLENGE);
  });
});
