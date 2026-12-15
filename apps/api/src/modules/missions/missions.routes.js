import { Router } from "express";
import { createMissionSchema, idParamsSchema, listMissionsQuerySchema } from "@drone-survey/shared";
import { validate } from "../../middleware/validate.js";

export function missionsRoutes({ missionsService }) {
  const router = Router();
  const withId = validate({ params: idParamsSchema });

  router.get("/", validate({ query: listMissionsQuerySchema }), async (req, res) => {
    res.json(await missionsService.list(req.valid.query));
  });

  router.post("/", validate({ body: createMissionSchema }), async (req, res) => {
    res.status(201).json(await missionsService.create(req.valid.body));
  });

  router.get("/:id", withId, async (req, res) => {
    res.json(await missionsService.get(req.valid.params.id));
  });

  router.get("/:id/logs", withId, async (req, res) => {
    res.json(await missionsService.listLogs(req.valid.params.id));
  });

  router.get("/:id/telemetry", withId, async (req, res) => {
    res.json(await missionsService.listTelemetry(req.valid.params.id));
  });

  router.post("/:id/start", withId, async (req, res) => {
    res.json(await missionsService.start(req.valid.params.id));
  });

  router.post("/:id/abort", withId, async (req, res) => {
    res.json(await missionsService.abort(req.valid.params.id));
  });

  return router;
}
