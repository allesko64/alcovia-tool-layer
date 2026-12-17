import { clearActionLog } from "./actionLog";
import { createApp } from "./app";
import { port } from "./config";

// A fresh start always begins from the original data, so the action log starts empty too.
clearActionLog();

const listenPort = port();
createApp().listen(listenPort, () => {
  console.log(`Alcovia tool layer listening on http://localhost:${listenPort}`);
});
