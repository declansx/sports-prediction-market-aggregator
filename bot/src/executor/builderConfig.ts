import type { BuilderConfig } from '@polymarket/clob-client-v2';

const ZERO_BYTES32 = `0x${'0'.repeat(64)}`;
const BYTES32_HEX_RE = /^0[xX][0-9a-fA-F]{64}$/;

/**
 * Parse an optional 32-byte Polymarket CLOB V2 builder code into a BuilderConfig.
 * Returns undefined when unset/blank so attribution remains strictly opt-in.
 */
export function parseOptionalBuilderConfig(rawCode?: string): BuilderConfig | undefined {
  if (!rawCode) return undefined;
  const trimmed = rawCode.trim();
  if (!trimmed) return undefined;

  if (!BYTES32_HEX_RE.test(trimmed)) {
    throw new Error('Invalid POLYMARKET_BUILDER_CODE: expected a 32-byte 0x-prefixed hex string');
  }

  const normalized = `0x${trimmed.slice(2).toLowerCase()}`;
  if (normalized === ZERO_BYTES32) {
    throw new Error('Invalid POLYMARKET_BUILDER_CODE: all-zero bytes32 is not allowed');
  }

  return { builderCode: normalized };
}
