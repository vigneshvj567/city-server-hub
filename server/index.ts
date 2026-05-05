import "dotenv/config";
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { runSeed } from "./seed";
import { connectDB } from "./db";
import { warmFoodImageSearchModel } from "./food-image-search";
import { startTaxiSchedulingService } from "./services/taxi-scheduling-service";

const app = express();

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    limit: "20mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

function normalizeJsonPayload(value: unknown): unknown {
  if (value == null || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeJsonPayload(item));
  }

  if (value instanceof Date || Buffer.isBuffer(value)) {
    return value;
  }

  const recordWithToObject = value as { toObject?: () => Record<string, unknown> };
  const source = typeof recordWithToObject.toObject === "function"
    ? recordWithToObject.toObject()
    : (value as Record<string, unknown>);

  const normalized: Record<string, unknown> = {};

  for (const [key, child] of Object.entries(source)) {
    if (key === "__v") {
      continue;
    }

    normalized[key] = normalizeJsonPayload(child);
  }

  if (typeof source._id === "string" && normalized.id === undefined) {
    normalized.id = source._id;
  }

  return normalized;
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    const normalizedBody = normalizeJsonPayload(bodyJson);
    capturedJsonResponse = normalizedBody as Record<string, any> | undefined;
    return originalResJson.apply(res, [normalizedBody, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  // Connect to MongoDB
  await connectDB();
  
  // Run database seed on startup (only inserts if data doesn't exist)
  await runSeed();

  startTaxiSchedulingService();
  
  const httpServer = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  const listenOptions: Parameters<typeof httpServer.listen>[0] = {
    port,
    host: "0.0.0.0",
  };

  if (process.platform !== "win32") {
    listenOptions.reusePort = true;
  }

  httpServer.listen(listenOptions, () => {
    log(`serving on port ${port}`);

    void warmFoodImageSearchModel().catch((error) => {
      console.warn("Food image search warmup skipped:", error);
    });
  });
})();
