import { Prisma } from "@prisma/client";

export function databaseUnavailable(error: unknown) {
  return error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      /^(P10\d\d|P2021|P2022|P2024|P2037)$/.test(error.code));
}

export function unavailableResponse() {
  return Response.json({ error: "Booking service temporarily unavailable." }, {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export function withDatabase<T extends unknown[], R>(handler: (...args: T) => Promise<R>) {
  return async (...args: T) => {
    try {
      return await handler(...args);
    } catch (error) {
      if (databaseUnavailable(error)) return unavailableResponse();
      throw error;
    }
  };
}

// Only public display components may substitute the explicitly marked preview.
export async function readCatalog<T>(load: () => Promise<T>) {
  if (!process.env.DATABASE_URL) return null;
  try {
    return await load();
  } catch (error) {
    if (!databaseUnavailable(error)) throw error;
    console.warn("Live catalog unavailable", error instanceof Error ? error.name : "database");
    return null;
  }
}
