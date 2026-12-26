ALTER TABLE "SiteMeasure"
  ADD COLUMN "roomRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "roomEditor" TEXT;

ALTER TABLE "SiteMeasureItem" ADD COLUMN "clientKey" TEXT;
CREATE UNIQUE INDEX "SiteMeasureItem_siteMeasureId_clientKey_key"
  ON "SiteMeasureItem"("siteMeasureId", "clientKey");
