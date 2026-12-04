import type { NextApiRequest, NextApiResponse } from "next";
import type { MockVerificationScenario } from "@/lib/mockVerify";
import { mockVerifyZeniPayment } from "@/lib/mockVerify";

const SCENARIOS: readonly MockVerificationScenario[] = [
  "valid",
  "pending",
  "failed",
  "invalid-amount",
  "duplicate-reference",
];

function isScenario(value: unknown): value is MockVerificationScenario {
  return typeof value === "string" && SCENARIOS.includes(value as MockVerificationScenario);
}

function parseBody(body: unknown): Parameters<typeof mockVerifyZeniPayment>[0] {
  if (typeof body !== "object" || body === null) {
    throw new Error("El body debe ser un objeto JSON.");
  }
  const data = body as Record<string, unknown>;
  const transactionHash = data.transactionHash;
  const expectedAmount = data.expectedAmount;
  const referenceId = data.referenceId;
  const network = data.network;

  if (typeof transactionHash !== "string") {
    throw new Error("transactionHash es obligatorio.");
  }
  if (typeof expectedAmount !== "string") {
    throw new Error("expectedAmount es obligatorio.");
  }
  if (typeof referenceId !== "string") {
    throw new Error("referenceId es obligatorio.");
  }
  if (network !== "ethereum" && network !== "base" && network !== "polygon") {
    throw new Error("network debe ser ethereum, base o polygon.");
  }

  return {
    transactionHash: transactionHash as `0x${string}`,
    expectedAmount,
    referenceId,
    network,
    ...(typeof data.currency === "string" ? { currency: data.currency } : {}),
    ...(isScenario(data.scenario) ? { scenario: data.scenario } : {}),
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Usá POST para verificar un pago." });
  }

  try {
    const result = await mockVerifyZeniPayment(parseBody(req.body));
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      error: error instanceof Error ? error.message : "No se pudo verificar el pago.",
    });
  }
}
