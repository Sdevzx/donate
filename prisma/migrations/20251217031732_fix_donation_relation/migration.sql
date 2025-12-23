/*
  Warnings:

  - Added the required column `topupId` to the `Donation` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `donation` ADD COLUMN `topupId` VARCHAR(191) NOT NULL;

-- AddForeignKey
ALTER TABLE `Donation` ADD CONSTRAINT `Donation_topupId_fkey` FOREIGN KEY (`topupId`) REFERENCES `TopupLog`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
