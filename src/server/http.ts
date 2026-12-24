import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Extra facts the caller needs to recover, such as a new id. */
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "invalid_json", "The request body must be JSON");
  }
}

/** Tells a program that hit a limit when to come back. */
function retryAfter({ details }: HttpError): HeadersInit {
  const seconds = details.retry_after_seconds;
  return seconds === undefined ? {} : { "Retry-After": String(seconds) };
}

/** Gives every API route the same error shape and hides internal errors. */
export function route<Args extends unknown[]>(
  handler: (request: NextRequest, ...args: Args) => Promise<NextResponse>,
) {
  return async (request: NextRequest, ...args: Args): Promise<NextResponse> => {
    try {
      return await handler(request, ...args);
    } catch (error) {
      if (error instanceof HttpError) {
        return NextResponse.json(
          {
            error: {
              ...error.details,
              code: error.code,
              message: error.message,
            },
          },
          { status: error.status, headers: retryAfter(error) },
        );
      }
      if (error instanceof ZodError) {
        const issues = error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        }));
        return NextResponse.json(
          {
            error: {
              code: "invalid_input",
              message: issues
                .map(({ field, message }) =>
                  field ? `${field}: ${message}` : message,
                )
                .join("; "),
              issues,
            },
          },
          { status: 400 },
        );
      }
      console.error(error);
      return NextResponse.json(
        { error: { code: "internal", message: "Something went wrong" } },
        { status: 500 },
      );
    }
  };
}
