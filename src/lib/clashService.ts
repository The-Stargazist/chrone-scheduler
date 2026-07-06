import { prisma } from "./prisma";
import { findBumpExistingMoves, findConflicts, findNextFreeSlot } from "./clash";

export type ClashResolutionType = "keep" | "bumpNew" | "bumpExisting";

type Candidate = { startTime: Date; endTime: Date };

export type ClashCheckResult =
  | {
      status: "conflict";
      conflicts: Awaited<ReturnType<typeof prisma.event.findMany>>;
      suggestions: {
        bumpNew: { startTime: Date; endTime: Date };
        bumpExisting: {
          id: string;
          title: string;
          startTime: Date;
          endTime: Date;
        }[];
      };
    }
  | {
      status: "ok";
      finalRange: { startTime: Date; endTime: Date };
      moves: { id: string; startTime: Date; endTime: Date }[];
    };

/**
 * Checks candidate against all other events (same day or not — a
 * personal timeline can't have same-time events regardless of date)
 * and resolves according to the requested resolution, if any.
 */
export async function checkClash(
  candidate: Candidate,
  excludeId: string | undefined,
  resolution: ClashResolutionType | undefined,
): Promise<ClashCheckResult> {
  // Cancelled tombstones (single-instance deletes from a recurring series)
  // aren't real active events and shouldn't block a slot.
  const allEvents = await prisma.event.findMany({ where: { isCancelled: false } });

  const conflicts = findConflicts(candidate, allEvents, excludeId);

  if (conflicts.length === 0 || resolution === "keep") {
    return { status: "ok", finalRange: candidate, moves: [] };
  }

  if (!resolution) {
    const bumpExistingMoves = findBumpExistingMoves(candidate, allEvents, excludeId);
    const titleById = new Map(allEvents.map((e) => [e.id, e.title]));

    return {
      status: "conflict",
      conflicts,
      suggestions: {
        bumpNew: findNextFreeSlot(candidate, allEvents, excludeId),
        bumpExisting: bumpExistingMoves.map((move) => ({
          ...move,
          title: titleById.get(move.id) ?? "Untitled event",
        })),
      },
    };
  }

  if (resolution === "bumpNew") {
    const slot = findNextFreeSlot(candidate, allEvents, excludeId);
    return { status: "ok", finalRange: slot, moves: [] };
  }

  // bumpExisting
  const moves = findBumpExistingMoves(candidate, allEvents, excludeId);
  return { status: "ok", finalRange: candidate, moves };
}

export async function applyMoves(
  moves: { id: string; startTime: Date; endTime: Date }[],
) {
  if (moves.length === 0) return [];
  return prisma.$transaction(
    moves.map((move) =>
      prisma.event.update({
        where: { id: move.id },
        data: { startTime: move.startTime, endTime: move.endTime },
      }),
    ),
  );
}
