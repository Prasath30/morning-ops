import type { Request, Response } from "express";
import { createApp } from "../src/server/app";
let bootstrap: ReturnType<typeof createApp> | undefined;
export default async function handler(req: Request, res: Response) {
  bootstrap ??= createApp().catch((error) => {
    bootstrap = undefined;
    throw error;
  });
  const { server } = await bootstrap;
  return server(req, res);
}
