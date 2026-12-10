export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.RUN_WORKER_IN_PROCESS !== "false") {
    const { startWorker } = await import("./lib/worker");
    startWorker();
  }
}
