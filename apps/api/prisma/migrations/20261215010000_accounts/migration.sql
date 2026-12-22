ALTER TABLE `User` ADD COLUMN `name` VARCHAR(100) NOT NULL DEFAULT '';

CREATE TABLE `VerificationToken` (
  `id` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `purpose` ENUM('VERIFY_EMAIL', 'RESET_PASSWORD') NOT NULL,
  `tokenHash` CHAR(64) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `consumedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `VerificationToken_tokenHash_key` (`tokenHash`),
  INDEX `VerificationToken_userId_purpose_idx` (`userId`, `purpose`),
  CONSTRAINT `VerificationToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `RefreshSession` (
  `id` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `familyId` CHAR(36) NOT NULL,
  `tokenHash` CHAR(64) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `revokedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `RefreshSession_tokenHash_key` (`tokenHash`),
  INDEX `RefreshSession_userId_idx` (`userId`),
  INDEX `RefreshSession_familyId_idx` (`familyId`),
  CONSTRAINT `RefreshSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ProfessionalProfile` (
  `userId` CHAR(36) NOT NULL,
  `profession` VARCHAR(100) NOT NULL,
  `specialization` VARCHAR(100) NOT NULL,
  `yearsExperience` INTEGER NOT NULL,
  `goal` VARCHAR(500) NOT NULL,
  `slug` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`userId`),
  UNIQUE INDEX `ProfessionalProfile_slug_key` (`slug`),
  CONSTRAINT `ProfessionalProfile_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

