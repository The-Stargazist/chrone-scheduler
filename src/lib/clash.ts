export type TimeRange = { id?: string; startTime: Date; endTime: Date };

export type BumpMove = { id: string; startTime: Date; endTime: Date };

function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.startTime < b.endTime && b.startTime < a.endTime;
}

export function findConflicts<T extends TimeRange>(
  candidate: TimeRange,
  events: T[],
  excludeId?: string,
): T[] {
  return events.filter(
    (event) => event.id !== excludeId && overlaps(candidate, event),
  );
}

/**
 * Finds the earliest slot at/after candidate.startTime, of the same
 * duration, that doesn't overlap any other event.
 */
export function findNextFreeSlot<T extends TimeRange>(
  candidate: TimeRange,
  events: T[],
  excludeId?: string,
): { startTime: Date; endTime: Date } {
  const duration = candidate.endTime.getTime() - candidate.startTime.getTime();
  const relevant = events
    .filter((e) => e.id !== excludeId)
    .slice()
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  let start = candidate.startTime.getTime();
  let changed = true;
  while (changed) {
    changed = false;
    for (const event of relevant) {
      const candStart = start;
      const candEnd = start + duration;
      if (
        candStart < event.endTime.getTime() &&
        event.startTime.getTime() < candEnd
      ) {
        start = event.endTime.getTime();
        changed = true;
      }
    }
  }

  return { startTime: new Date(start), endTime: new Date(start + duration) };
}

/**
 * Keeps candidate at its requested slot, and computes how far forward
 * each conflicting (and cascade-affected) existing event must move to
 * make room, preserving each moved event's own duration.
 */
export function findBumpExistingMoves<T extends TimeRange & { id: string }>(
  candidate: TimeRange,
  events: T[],
  excludeId?: string,
): BumpMove[] {
  const relevant = events
    .filter((e) => e.id !== excludeId)
    .slice()
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  const moves: BumpMove[] = [];
  let pointer = candidate.endTime.getTime();

  for (const event of relevant) {
    const eventStart = event.startTime.getTime();
    const eventEnd = event.endTime.getTime();
    const overlapsCandidate =
      candidate.startTime.getTime() < eventEnd && eventStart < candidate.endTime.getTime();
    const overlapsCascade = moves.length > 0 && eventStart < pointer;

    if (overlapsCandidate || overlapsCascade) {
      const duration = eventEnd - eventStart;
      const newStart = Math.max(eventStart, pointer);
      const newEnd = newStart + duration;
      moves.push({ id: event.id, startTime: new Date(newStart), endTime: new Date(newEnd) });
      pointer = newEnd;
    } else if (eventStart >= pointer) {
      break;
    }
  }

  return moves;
}
