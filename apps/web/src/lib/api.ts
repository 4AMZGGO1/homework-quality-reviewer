import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { logger } from "./logger";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors?: Record<string, string[] | undefined>,
  ) {
    super(message);
  }
}

export function requestId(request: Request): string {
  const supplied = request.headers.get("x-request-id");
  return supplied && /^[A-Za-z0-9._:-]{1,100}$/u.test(supplied) ? supplied : crypto.randomUUID();
}

export function apiErrorResponse(error: unknown, id: string): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          requestId: id,
          fieldErrors: error.fieldErrors,
        },
      },
      { status: error.status, headers: { "x-request-id": id } },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "提交的数据不符合要求",
          requestId: id,
          fieldErrors: error.flatten().fieldErrors,
        },
      },
      { status: 400, headers: { "x-request-id": id } },
    );
  }
  logger.error({ requestId: id, error }, "unhandled API error");
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "服务暂时不可用，请稍后重试",
        requestId: id,
      },
    },
    { status: 500, headers: { "x-request-id": id } },
  );
}

export function noStoreJson(data: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(data, init);
  response.headers.set("cache-control", "private, no-store");
  return response;
}
