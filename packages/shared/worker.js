import express from "express";
export function serve(handler, port) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.post("/", async (req, res) => res.json(await handler(req.body)));
  app.get("/health", (req, res) => res.json({ ok: true }));
  return app.listen(port, "127.0.0.1");
}
