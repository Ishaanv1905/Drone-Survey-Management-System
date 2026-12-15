import { Router } from "express";

export function healthRoutes({ prisma }) {
  const router = Router();

  // 200 when the API can serve requests, 503 when it cannot reach the database.
  router.get("/", async (req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: "ok", database: "up", uptimeSeconds: Math.round(process.uptime()) });
    } catch (err) {
      req.log.error({ err }, "Health check could not reach the database");
      res.status(503).json({ status: "error", database: "down" });
    }
  });

  return router;
}
