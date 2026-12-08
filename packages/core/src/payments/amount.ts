import { InvalidAmountError } from "./errors";

/**
 * Convierte un monto humano ("49.00") a unidades base (wei / unidades del
 * token) sin usar punto flotante. Rechaza negativos, notación científica y
 * más decimales de los que soporta el activo.
 */
export function parseAmount(amount: string, decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
    throw new InvalidAmountError(`Decimales inválidos: ${decimals}. Debe ser un entero entre 0 y 36.`);
  }

  const value = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(value)) {
    throw new InvalidAmountError(`Monto inválido: "${amount}". Usá un número positivo como "49.00".`);
  }

  const [whole = "0", fraction = ""] = value.split(".");
  if (fraction.length > decimals) {
    throw new InvalidAmountError(
      `Monto inválido: "${amount}" tiene más de ${decimals} decimales para este activo.`,
    );
  }

  const baseUnits = BigInt(`${whole}${fraction.padEnd(decimals, "0")}`);
  if (baseUnits <= 0n) {
    throw new InvalidAmountError(`Monto inválido: "${amount}". El monto debe ser mayor a cero.`);
  }
  return baseUnits;
}

/**
 * Convierte unidades base a un string decimal canónico, sin ceros a la
 * izquierda ni finales: `49000000n` con 6 decimales → `"49"`.
 */
export function formatAmount(baseUnits: bigint, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
    throw new InvalidAmountError(`Decimales inválidos: ${decimals}. Debe ser un entero entre 0 y 36.`);
  }
  if (baseUnits < 0n) {
    throw new InvalidAmountError("El monto en unidades base no puede ser negativo.");
  }

  const padded = baseUnits.toString().padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals);
  let fraction = padded.slice(padded.length - decimals);
  while (fraction.endsWith("0")) fraction = fraction.slice(0, -1);
  return fraction.length > 0 ? `${whole}.${fraction}` : whole;
}
