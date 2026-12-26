import cors, { CorsOptions } from "cors";
import dotenv from "dotenv";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { Request } from "express";
import { AppError } from "../utils/AppError";
import { getCanonicalWebOrigin } from "../config/domains";

dotenv.config();

const isDevelopment = process.env.NODE_ENV === "development";

function readPositiveInt(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function allowedOrigins(): Set<string> {
  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

  const canonicalWebOrigin = getCanonicalWebOrigin();
  if (canonicalWebOrigin) configured.push(canonicalWebOrigin);

  if (isDevelopment) {
    configured.push(
      "http://localhost:3000",
      "http://localhost:5173",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:5173"
    );
  }

  return new Set(configured);
}

const origins = allowedOrigins();

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Apps nativas, Postman y llamadas server-to-server no envían Origin.
    if (!origin || origins.has(origin.replace(/\/$/, ""))) {
      callback(null, true);
      return;
    }

    callback(new AppError("Origin not allowed", 403));
  },
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Authorization", "Content-Type", "Accept", "Idempotency-Key"],
  maxAge: 86400,
};

const windowMs = readPositiveInt("RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000);

function authenticationLimitKey(req: Request): string {
  // Refreshes proxied by Web share an outbound IP. Only a verified JWT may
  // select an account bucket; malformed tokens retain the anonymous IP limit.
  if ((req.path === "/auth/refresh" || (req.baseUrl === "/auth" && req.path === "/refresh")) &&
      typeof req.body?.refresh_token === "string" && process.env.JWT_REFRESH_SECRET) {
    try {
      const claims = jwt.verify(req.body.refresh_token, process.env.JWT_REFRESH_SECRET, { algorithms: ["HS256"] });
      if (typeof claims !== "string" && typeof claims.sub === "string") return `refresh:${claims.sub}`;
    } catch { /* Invalid credentials do not control the limiter identity. */ }
  }
  return ipKeyGenerator(req.ip ?? "unknown");
}

export const apiRateLimiter = rateLimit({
  windowMs,
  limit: readPositiveInt("RATE_LIMIT_MAX", 300),
  keyGenerator: authenticationLimitKey,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => req.path === "/health/live",
  message: { error: "Demasiadas solicitudes. Intenta nuevamente más tarde." },
});

export const authRateLimiter = rateLimit({
  windowMs,
  limit: readPositiveInt("AUTH_RATE_LIMIT_MAX", 40),
  keyGenerator: authenticationLimitKey,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "Demasiados intentos de acceso. Intenta nuevamente más tarde.",
  },
});

export const corsMiddleware = cors(corsOptions);
export const pickupRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30,
  // Preview + confirmation are two requests; successful deliveries must not
  // consume the failed-code budget used to prevent guessing.
  skipSuccessfulRequests: true,
  keyGenerator: req => req.user!.id,
  standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "Demasiados intentos de validacion. Intenta mas tarde." },
});
