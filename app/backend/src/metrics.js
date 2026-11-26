import client from "prom-client";

client.collectDefaultMetrics();

const httpDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
});

/** Express middleware: records duration per route (route pattern, not raw URL, to keep labels bounded). */
export function httpMetrics(req, res, next) {
  const end = httpDuration.startTimer();
  res.on("finish", () => {
    end({
      method: req.method,
      route: req.route?.path ?? "unmatched",
      status: res.statusCode,
    });
  });
  next();
}

export const register = client.register;
