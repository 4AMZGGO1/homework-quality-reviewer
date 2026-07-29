import { Counter, Gauge, Histogram, Registry } from "prom-client";

const globalForMetrics = globalThis as unknown as {
  homeworkMetrics?: {
    registry: Registry;
    uploads: Counter;
    uploadBytes: Histogram;
    activeWorker: Gauge;
  };
};

export function metrics() {
  if (!globalForMetrics.homeworkMetrics) {
    const registry = new Registry();
    const uploads = new Counter({
      name: "homework_uploads_total",
      help: "Accepted homework image uploads",
      registers: [registry],
    });
    const uploadBytes = new Histogram({
      name: "homework_upload_bytes",
      help: "Normalized homework image byte size",
      buckets: [100_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000],
      registers: [registry],
    });
    const activeWorker = new Gauge({
      name: "homework_worker_healthy",
      help: "Whether a worker heartbeat was observed during the readiness window",
      registers: [registry],
    });
    globalForMetrics.homeworkMetrics = { registry, uploads, uploadBytes, activeWorker };
  }
  return globalForMetrics.homeworkMetrics;
}
