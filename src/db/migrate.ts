import { getDatabaseHandle } from "./index";

const handle = getDatabaseHandle();
console.log(`[OpsVault] SQLite schema synchronized at: ${handle.filePath}`);
handle.close();
