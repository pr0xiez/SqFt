BEGIN;
ALTER TABLE "User" ADD COLUMN "loginEmail" TEXT;
UPDATE "User" SET "loginEmail" = "email";
CREATE UNIQUE INDEX "User_loginEmail_key" ON "User"("loginEmail");
CREATE UNIQUE INDEX "User_orgId_email_key" ON "User"("orgId", "email");
DROP INDEX "User_email_key";
COMMIT;
