/*
  Warnings:

  - You are about to drop the `donatelog` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterTable
ALTER TABLE `topuplog` ADD COLUMN `isDonated` BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE `donatelog`;

-- CreateTable
CREATE TABLE `Donation` (
    `id` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `method` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
