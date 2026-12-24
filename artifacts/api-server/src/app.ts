import express, { type Express } from "express";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { passport } from "./middlewares/auth";
import { csrfProtection } from "./middlewares/csrf";
import { errorHandler } from "./middlewares/errors";
import { sessionMiddleware } from "./middlewares/session";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// Same-origin only: no CORS headers are sent.
app.set("trust proxy", 1);
app.use(express.json({ limit: "100kb" }));
app.use("/api", sessionMiddleware, passport.initialize(), passport.session(), csrfProtection, router);
app.use(errorHandler);

export default app;
