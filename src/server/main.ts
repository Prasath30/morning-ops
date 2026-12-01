import { createApp } from "./app";
import express from "express";
import path from "node:path";
async function main() {
  const { app, server } = await createApp();
  server.use(express.static(path.resolve("dist/client")));
  await app.listen(Number(process.env.PORT ?? 3001), "0.0.0.0");
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
