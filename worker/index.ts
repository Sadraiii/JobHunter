// Standalone worker: `npm run worker`. Use this when RUN_WORKER_IN_PROCESS=false.
import { startWorker } from "../lib/worker";

startWorker({ concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2) });
process.on("SIGTERM", () => process.exit(0));
