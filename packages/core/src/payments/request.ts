import type { ErenChainConfig, ErenTokenInfo, ErenTransactionRequest } from "../types";
import { InvalidAmountError, InvalidTokenError } from "./errors";

const ERC20_TRANSFER_SELECTOR = "0xa9059cbb";
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const UINT256_MAX = 2n ** 256n - 1n;

export interface BuildPaymentRequestInput {
  readonly chain: ErenChainConfig;
  readonly amountBaseUnits: bigint;
  /** Presente para ERC-20; ausente para la moneda nativa. */
  readonly token?: ErenTokenInfo;
}

export function isValidTokenAddress(value: string): value is `0x${string}` {
  return ADDRESS_PATTERN.test(value);
}

/**
 * Codifica `transfer(address,uint256)` sin dependencias externas. El calldata
 * es el selector de 4 bytes seguido de dos palabras de 32 bytes.
 */
export function encodeErc20Transfer(
  recipient: `0x${string}`,
  amountBaseUnits: bigint,
): `0x${string}` {
  if (!isValidTokenAddress(recipient)) {
    throw new InvalidTokenError(`Dirección de destino inválida: "${recipient}".`);
  }
  if (amountBaseUnits <= 0n || amountBaseUnits > UINT256_MAX) {
    throw new InvalidAmountError("El monto en unidades base no es representable como uint256.");
  }

  const recipientWord = recipient.slice(2).toLowerCase().padStart(64, "0");
  const amountWord = amountBaseUnits.toString(16).padStart(64, "0");
  return `${ERC20_TRANSFER_SELECTOR}${recipientWord}${amountWord}`;
}

export interface BuildEip681UriInput {
  readonly chain: ErenChainConfig;
  readonly amountBaseUnits: bigint;
  /** Presente para ERC-20; ausente para la moneda nativa. */
  readonly token?: ErenTokenInfo;
}

/**
 * Construye una URI EIP-681 para que el pagador la escanee o la copie:
 * - Nativa: `ethereum:<recipient>@<chainId>?value=<wei>`.
 * - ERC-20: `ethereum:<token>@<chainId>/transfer?address=<recipient>&uint256=<amount>`.
 *
 * El monto siempre va en unidades base para no perder precisión.
 */
export function buildEip681Uri(input: BuildEip681UriInput): string {
  if (input.amountBaseUnits <= 0n || input.amountBaseUnits > UINT256_MAX) {
    throw new InvalidAmountError("El monto en unidades base no es representable como uint256.");
  }

  const { chain } = input;
  if (input.token !== undefined) {
    if (!isValidTokenAddress(input.token.address)) {
      throw new InvalidTokenError(`Dirección de token inválida: "${input.token.address}".`);
    }
    return `ethereum:${input.token.address}@${chain.chainId}/transfer?address=${chain.wallet}&uint256=${input.amountBaseUnits}`;
  }

  return `ethereum:${chain.wallet}@${chain.chainId}?value=${input.amountBaseUnits}`;
}

/**
 * Construye la transacción a firmar. Nativa: transferencia directa a la wallet
 * receptora. ERC-20: `transfer(walletReceptora, monto)` contra el contrato del
 * token, con `value: 0`.
 */
export function buildPaymentRequest(input: BuildPaymentRequestInput): ErenTransactionRequest {
  if (input.token !== undefined) {
    if (!isValidTokenAddress(input.token.address)) {
      throw new InvalidTokenError(`Dirección de token inválida: "${input.token.address}".`);
    }
    return {
      to: input.token.address,
      value: 0n,
      data: encodeErc20Transfer(input.chain.wallet, input.amountBaseUnits),
    };
  }

  if (input.amountBaseUnits > UINT256_MAX) {
    throw new InvalidAmountError("El monto en unidades base no es representable como uint256.");
  }

  return {
    to: input.chain.wallet,
    value: input.amountBaseUnits,
  };
}
