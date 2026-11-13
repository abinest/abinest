-- CreateTable
CREATE TABLE "hello_calls" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "args" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hello_calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hello_calls_roomId_createdAt_idx" ON "hello_calls"("roomId", "createdAt");
