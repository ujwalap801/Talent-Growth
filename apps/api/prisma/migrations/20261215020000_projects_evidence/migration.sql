CREATE TABLE `Project` (
  `id` CHAR(36) NOT NULL,
  `ownerId` CHAR(36) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `description` TEXT NOT NULL,
  `role` VARCHAR(160) NOT NULL,
  `startDate` DATE NULL,
  `endDate` DATE NULL,
  `challenge` TEXT NOT NULL,
  `approach` TEXT NOT NULL,
  `tools` TEXT NOT NULL,
  `outcome` TEXT NOT NULL,
  `externalUrl` VARCHAR(2048) NULL,
  `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `Project_ownerId_status_idx` (`ownerId`, `status`),
  CONSTRAINT `Project_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ProjectEvidence` (
  `id` CHAR(36) NOT NULL,
  `projectId` CHAR(36) NOT NULL,
  `originalName` VARCHAR(255) NOT NULL,
  `mime` VARCHAR(40) NOT NULL,
  `sizeBytes` INTEGER NOT NULL,
  `state` ENUM('QUARANTINED') NOT NULL DEFAULT 'QUARANTINED',
  `consentAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `ProjectEvidence_projectId_idx` (`projectId`),
  CONSTRAINT `ProjectEvidence_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `EvidenceAsset` (
  `evidenceId` CHAR(36) NOT NULL,
  `bytes` MEDIUMBLOB NOT NULL,
  PRIMARY KEY (`evidenceId`),
  CONSTRAINT `EvidenceAsset_evidenceId_fkey` FOREIGN KEY (`evidenceId`) REFERENCES `ProjectEvidence`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

