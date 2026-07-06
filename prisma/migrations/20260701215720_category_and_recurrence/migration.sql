/*
  Warnings:

  - You are about to drop the column `type` on the `Event` table. All the data in the column will be lost.
  - Added the required column `category` to the `Event` table without a default value. This is not possible if the table is not empty.

  Data migration: existing `type` values are mapped to the new `category`
  buckets before the old column is dropped:
    gym       -> fitness
    meeting   -> work
    personal  -> personal
    scheduled -> other

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Event" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "startTime" DATETIME NOT NULL,
    "endTime" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "recurrenceRule" TEXT,
    "recurrenceParentId" TEXT,
    "exceptionDate" DATETIME,
    "isCancelled" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Event_recurrenceParentId_fkey" FOREIGN KEY ("recurrenceParentId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Event" ("id", "title", "category", "startTime", "endTime", "createdAt", "updatedAt")
SELECT
  "id",
  "title",
  CASE "type"
    WHEN 'gym' THEN 'fitness'
    WHEN 'meeting' THEN 'work'
    WHEN 'personal' THEN 'personal'
    WHEN 'scheduled' THEN 'other'
    ELSE 'other'
  END,
  "startTime",
  "endTime",
  "createdAt",
  "updatedAt"
FROM "Event";
DROP TABLE "Event";
ALTER TABLE "new_Event" RENAME TO "Event";
CREATE INDEX "Event_startTime_idx" ON "Event"("startTime");
CREATE INDEX "Event_recurrenceParentId_idx" ON "Event"("recurrenceParentId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
