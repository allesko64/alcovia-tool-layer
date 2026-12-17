import express, { type Express, type Request, type Response } from "express";
import { clearActionLog } from "./actionLog";
import { dataDir } from "./config";
import { Store } from "./data/store";

export interface AppContext {
  app: Express;
  store: Store;
}

type ErrorCode = "forbidden" | "not_found" | "invalid_request" | "needs_clarification";

function sendError(res: Response, status: number, code: ErrorCode, message: string): void {
  res.status(status).json({ ok: false, error: { code, message } });
}

/** Builds the app. Data is loaded once, here. */
export function createAppContext(): AppContext {
  const store = new Store(dataDir());
  const app = express();
  app.disable("x-powered-by");

  // Placeholder until Goal 6 fills in the eight tools.
  app.get("/tools", (_req: Request, res: Response) => {
    res.json({ tools: [] });
  });

  app.post("/reset", (_req: Request, res: Response) => {
    store.reset();
    clearActionLog();
    res.json({ ok: true, data: { reset: true } });
  });

  // Anything else is a JSON error, never an HTML page.
  app.use((_req: Request, res: Response) => {
    sendError(res, 404, "not_found", "No such endpoint.");
  });

  return { app, store };
}

export function createApp(): Express {
  return createAppContext().app;
}
