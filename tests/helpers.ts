import type { Express } from "express";
import request from "supertest";
import { ERROR_CODES } from "../src/errors";

export interface ToolResponse {
  status: number;
  body: {
    ok: boolean;
    data?: unknown;
    error?: { code: string; message: string };
  };
}

/** Calls `POST /tools/<tool>` with a standard request envelope. */
export async function callTool(
  app: Express,
  tool: string,
  caller: { caller_id: unknown; role: unknown },
  args: unknown = {},
): Promise<ToolResponse> {
  const res = await request(app)
    .post(`/tools/${tool}`)
    .send({ caller_id: caller.caller_id, role: caller.role, args });
  return { status: res.status, body: res.body };
}

export const asParent = (caller_id: string) => ({ caller_id, role: "parent" });
export const asTeen = (caller_id: string) => ({ caller_id, role: "teen" });
export const asCoach = (caller_id: string) => ({ caller_id, role: "coach" });

export function expectError(res: ToolResponse, code: (typeof ERROR_CODES)[number]): void {
  if (res.body.ok !== false || res.body.error?.code !== code) {
    throw new Error(`Expected error "${code}" but got: ${JSON.stringify(res.body)}`);
  }
}
