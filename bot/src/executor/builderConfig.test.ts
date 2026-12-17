import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Chain, ClobClient } from '@polymarket/clob-client-v2';
import { parseOptionalBuilderConfig } from './builderConfig';

const VALID_UPPER = `0X${'AB12'.repeat(16)}`;
const VALID_LOWER = `0x${'ab12'.repeat(16)}`;
const ZERO_HEX = `0x${'0'.repeat(64)}`;
const DUMMY_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

describe('parseOptionalBuilderConfig', () => {
  it('returns undefined when unset or whitespace', () => {
    expect(parseOptionalBuilderConfig(undefined)).toBeUndefined();
    expect(parseOptionalBuilderConfig('')).toBeUndefined();
    expect(parseOptionalBuilderConfig('   \t\n ')).toBeUndefined();
  });

  it('normalizes valid 32-byte 0x/0X hex strings to lowercase', () => {
    expect(parseOptionalBuilderConfig(`  ${VALID_UPPER}  `)).toEqual({
      builderCode: VALID_LOWER,
    });
    expect(parseOptionalBuilderConfig(VALID_LOWER)).toEqual({
      builderCode: VALID_LOWER,
    });
  });

  it('rejects malformed or all-zero builder codes', () => {
    expect(() => parseOptionalBuilderConfig('ab12'.repeat(16))).toThrow(
      /32-byte 0x-prefixed hex/,
    );
    expect(() => parseOptionalBuilderConfig('0x1234')).toThrow(/32-byte 0x-prefixed hex/);
    expect(() => parseOptionalBuilderConfig(`0x${'zz'.repeat(32)}`)).toThrow(
      /32-byte 0x-prefixed hex/,
    );
    expect(() => parseOptionalBuilderConfig(ZERO_HEX)).toThrow(/all-zero bytes32/);
  });

  it('wires cleanly into real @polymarket/clob-client-v2 ClobClient', () => {
    const omitted = parseOptionalBuilderConfig('');
    const plainClient = new ClobClient({
      host: 'https://clob.polymarket.com',
      chain: Chain.POLYGON,
      ...(omitted ? { builderConfig: omitted } : {}),
    });
    expect(plainClient.builderConfig).toBeUndefined();

    const parsed = parseOptionalBuilderConfig(VALID_UPPER);
    const attributedClient = new ClobClient({
      host: 'https://clob.polymarket.com',
      chain: Chain.POLYGON,
      ...(parsed ? { builderConfig: parsed } : {}),
    });
    expect(attributedClient.builderConfig).toEqual({ builderCode: VALID_LOWER });
  });
});

describe('executePolymarketOrder builderConfig wiring', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  async function runOrderWithEnv(overrides: {
    POLYMARKET_BUILDER_CODE?: string;
    POLY_BUILDER_CODE?: string;
  }) {
    const ctorCalls: Array<Record<string, unknown>> = [];

    vi.doMock('../config', () => ({
      config: {
        POLYMARKET_API_URL: 'https://clob.polymarket.com',
        POLYMARKET_PRIVATE_KEY: DUMMY_KEY,
        POLYMARKET_API_KEY: 'api-key',
        POLYMARKET_SECRET: 'api-secret',
        POLYMARKET_PASSPHRASE: 'api-pass',
        POLYMARKET_FUNDER_ADDRESS: '0x0000000000000000000000000000000000000001',
        ...overrides,
      },
    }));

    vi.doMock('@polymarket/clob-client-v2', async () => {
      const actual = await vi.importActual<typeof import('@polymarket/clob-client-v2')>(
        '@polymarket/clob-client-v2',
      );
      class SpyClobClient {
        constructor(opts: Record<string, unknown>) {
          ctorCalls.push(opts);
        }
        getTickSize = vi.fn().mockResolvedValue('0.01');
        getNegRisk = vi.fn().mockResolvedValue(false);
        createMarketOrder = vi.fn().mockResolvedValue({ signed: true });
        postOrder = vi.fn().mockResolvedValue({ success: true, orderID: 'ord_1' });
      }
      return {
        ...actual,
        ClobClient: SpyClobClient,
      };
    });

    const { executePolymarketOrder } = await import('./polymarket');
    const res = await executePolymarketOrder('token-123', 10, 0.55);
    return { ctorCalls, res };
  }

  it('omits builderConfig from ClobClient options when unset', async () => {
    const { ctorCalls, res } = await runOrderWithEnv({});
    expect(res.orderId).toBe('ord_1');
    expect(ctorCalls).toHaveLength(1);
    expect('builderConfig' in ctorCalls[0]).toBe(false);
  });

  it('passes normalized builderConfig when POLYMARKET_BUILDER_CODE is set', async () => {
    const { ctorCalls } = await runOrderWithEnv({ POLYMARKET_BUILDER_CODE: VALID_UPPER });
    expect(ctorCalls).toHaveLength(1);
    expect(ctorCalls[0].builderConfig).toEqual({ builderCode: VALID_LOWER });
  });

  it('supports POLY_BUILDER_CODE fallback when POLYMARKET_BUILDER_CODE is unset', async () => {
    const { ctorCalls } = await runOrderWithEnv({ POLY_BUILDER_CODE: VALID_LOWER });
    expect(ctorCalls).toHaveLength(1);
    expect(ctorCalls[0].builderConfig).toEqual({ builderCode: VALID_LOWER });
  });
});
