import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { clearActionLog } from "./actionLog";
import { dataDir } from "./config";
import { Store } from "./data/store";
import { dispatch } from "./dispatch";
import { failure } from "./envelope";
import { HTTP_STATUS, type ErrorCode } from "./errors";
import { buildToolCatalog } from "./toolCatalog";

/** D14: the whole request body may be at most 10 KB. Bigger bodies are refused before they are read. */
export const MAX_BODY = "10kb";

export interface AppContext {
  app: Express;
  store: Store;
}

function sendError(res: Response, code: ErrorCode, message: string): void {
  res.status(HTTP_STATUS[code]).json(failure(code, message));
}

/** Builds the app. Data is loaded once, here. */
export function createAppContext(): AppContext {
  const store = new Store(dataDir());
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: MAX_BODY }));

  // Built once: the list never changes while the service runs.
  const catalog = { tools: buildToolCatalog() };
  app.get("/tools", (_req: Request, res: Response) => {
    res.json(catalog);
  });

  app.post("/tools/:name", (req: Request<{ name: string }>, res: Response) => {
    const result = dispatch(store, req.params.name, req.body);
    res.status(result.status).json(result.body);
  });

  app.post("/reset", (_req: Request, res: Response) => {
    store.reset();
    clearActionLog();
    res.json({ ok: true, data: { reset: true } });
  });

  // Anything else is a JSON error, never an HTML page.
  app.use((_req: Request, res: Response) => {
    sendError(res, "not_found", "No such endpoint.");
  });

  // Last line of defence. Must keep its 4 parameters or Express will not treat it as an error handler.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (isBodyParserError(error)) {
      const tooLarge = (error as { type?: unknown }).type === "entity.too.large";
      sendError(
        res,
        "invalid_request",
        tooLarge
          ? `The request body is too large. The most allowed is ${MAX_BODY.toUpperCase()}.`
          : "The request body is not valid JSON.",
      );
      return;
    }
    // D13: an unexpected crash. Say nothing about the cause and nothing about any data.
    console.error("Unexpected error while handling a request:", error);
    res
      .status(500)
      .json(failure("invalid_request", "Something went wrong. Nothing was changed. Please try again."));
  });

  return { app, store };
}

export function createApp(): Express {
  return createAppContext().app;
}

/** body-parser errors carry a `type` such as "entity.parse.failed". */
function isBodyParserError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    typeof error.type === "string" &&
    error.type.startsWith("entity.")
  );
}
