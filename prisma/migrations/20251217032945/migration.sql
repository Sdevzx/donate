/*
  Warnings:

  - Added the required column `message` to the `donation` table without a default value. This is not possible if the table is not empty.
  - Added the required column `name` to the `donation` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `donation` ADD COLUMN `message` VARCHAR(191) NOT NULL,
    ADD COLUMN `name` VARCHAR(191) NOT NULL;
