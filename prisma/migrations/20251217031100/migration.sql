/*
  Warnings:

  - You are about to drop the column `userId` on the `donatelog` table. All the data in the column will be lost.
  - You are about to drop the column `userId` on the `topuplog` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `donatelog` DROP COLUMN `userId`;

-- AlterTable
ALTER TABLE `topuplog` DROP COLUMN `userId`;
