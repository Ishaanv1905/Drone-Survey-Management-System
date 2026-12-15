import { Router } from "express";

export function analyticsRoutes({ analyticsService }) {
  const router = Router();

  router.get("/", async (req, res) => {
    res.json(await analyticsService.getSummary());
  });

  return router;
}
