import { z } from "zod";
import { CHAIN_KEYS } from "./chains";

/** Entornos soportados por el SDK. */
export const zEnvironmentSchema = z.enum(["dev", "testnet", "prod"]);

/** Red EVM habilitable por variables de entorno. */
export const zChainKeySchema = z.enum(CHAIN_KEYS);

const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

export const zWalletSchema = z
  .string()
  .regex(ADDRESS_PATTERN, "debe ser una dirección EVM con prefijo 0x y 40 caracteres hexadecimales");

export const zRpcUrlSchema = z.string().url("debe ser una URL http(s) válida");

/** Esquema de una red ya resuelta para el entorno activo. */
export const zChainConfigSchema = z.object({
  key: zChainKeySchema,
  name: z.string().min(1),
  chainId: z.number().int().positive(),
  rpcUrl: zRpcUrlSchema,
  wallet: zWalletSchema,
  nativeCurrency: z.string().min(1),
  currencies: z.array(z.string().min(1)).min(1),
  enabled: z.boolean(),
});

/**
 * Esquema maestro de `ZeniConfig`. Se aplica como segunda barrera después de
 * validar cada variable: si el objeto final no cumple, la configuración se
 * rechaza igual.
 */
export const zZeniConfigSchema = z
  .object({
    environment: zEnvironmentSchema,
    isTestnet: z.boolean(),
    chains: z.record(zChainKeySchema, zChainConfigSchema),
    enabledChains: z.array(zChainKeySchema).min(1),
    defaultChain: zChainKeySchema,
  })
  .superRefine((config, ctx) => {
    if (!config.enabledChains.includes(config.defaultChain)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["defaultChain"],
        message: "la red por defecto debe estar entre las redes habilitadas",
      });
    }
  });
