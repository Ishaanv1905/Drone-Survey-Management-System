import { Router } from "express";
import {
  createDroneSchema,
  idParamsSchema,
  listDronesQuerySchema,
  updateDroneStatusSchema,
} from "@drone-survey/shared";
import { validate } from "../../middleware/validate.js";

export function dronesRoutes({ dronesService }) {
  const router = Router();

  router.get("/", validate({ query: listDronesQuerySchema }), async (req, res) => {
    res.json(await dronesService.list(req.valid.query));
  });

  router.post("/", validate({ body: createDroneSchema }), async (req, res) => {
    res.status(201).json(await dronesService.create(req.valid.body));
  });

  router.patch(
    "/:id/status",
    validate({ params: idParamsSchema, body: updateDroneStatusSchema }),
    async (req, res) => {
      res.json(await dronesService.setStatus(req.valid.params.id, req.valid.body.status));
    },
  );

  return router;
}
