import "reflect-metadata";
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Query,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import express from "express";
import raw from "../../data/service-usage.json";
import { dashboard, normalize, validDate } from "../domain/usage";
@Injectable()
export class UsageService {
  readonly data = normalize(raw);
  get(query: Record<string, unknown>) {
    const from = query.from ?? this.data.bounds.from,
      to = query.to ?? this.data.bounds.to,
      service = query.service;
    if (!validDate(from) || !validDate(to))
      throw new BadRequestException(
        "from and to must be valid YYYY-MM-DD calendar dates.",
      );
    if (from > to)
      throw new BadRequestException("from must be on or before to.");
    if (from < this.data.bounds.from || to > this.data.bounds.to)
      throw new BadRequestException(
        `Date range must be within ${this.data.bounds.from} and ${this.data.bounds.to}.`,
      );
    if (
      service !== undefined &&
      (typeof service !== "string" || !this.data.services.includes(service))
    )
      throw new BadRequestException(
        "Unknown service. Use /api/services for valid identifiers.",
      );
    return dashboard(this.data, {
      from,
      to,
      service: service as string | undefined,
    });
  }
}
@Controller("api")
class UsageController {
  constructor(@Inject(UsageService) private readonly usage: UsageService) {}
  @Get("health") health() {
    return { status: "ok", datasetThrough: this.usage.data.bounds.to };
  }
  @Get("services") services() {
    return {
      services: this.usage.data.services,
      bounds: this.usage.data.bounds,
    };
  }
  @Get("dashboard") get(@Query() query: Record<string, unknown>) {
    return this.usage.get(query);
  }
}
@Module({ controllers: [UsageController], providers: [UsageService] })
class AppModule {}
export async function createApp() {
  const server = express();
  server.disable("x-powered-by");
  const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    logger: process.env.NODE_ENV === "test" ? false : ["error", "warn", "log"],
  });
  app.enableShutdownHooks();
  await app.init();
  return { app, server };
}
