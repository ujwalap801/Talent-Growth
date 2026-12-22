ALTER TABLE `User` ADD COLUMN `emailUpdates` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `ProfessionalProfile` ADD COLUMN `details` JSON NULL;

CREATE TABLE `ManualSkill` (
  `id` CHAR(36) NOT NULL,
  `ownerId` CHAR(36) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `normalizedName` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `ManualSkill_ownerId_normalizedName_key` (`ownerId`, `normalizedName`),
  CONSTRAINT `ManualSkill_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
