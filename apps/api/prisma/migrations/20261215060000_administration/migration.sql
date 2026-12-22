ALTER TABLE `User` ADD COLUMN `role` ENUM('PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN') NOT NULL DEFAULT 'PROFESSIONAL';

CREATE TABLE `TaxonomyEntry` (
  `id` CHAR(36) NOT NULL,
  `kind` ENUM('INDUSTRY', 'PROFESSION', 'SPECIALIZATION', 'SKILL_CATEGORY', 'SKILL', 'SYNONYM', 'PROJECT_FIELD') NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `normalizedName` VARCHAR(191) NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `TaxonomyEntry_kind_normalizedName_key` (`kind`, `normalizedName`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PortfolioReport` (
  `id` CHAR(36) NOT NULL,
  `slug` VARCHAR(64) NOT NULL,
  `ownerId` CHAR(36) NOT NULL,
  publicationAt DATETIME(3) NOT NULL,
  `analysisId` CHAR(36) NOT NULL,
  `target` ENUM('PORTFOLIO', 'CASE_STUDY') NOT NULL,
  `reason` ENUM('PRIVACY', 'COPYRIGHT', 'MISLEADING', 'OTHER') NOT NULL,
  `details` VARCHAR(1500) NOT NULL,
  `status` ENUM('OPEN', 'DISMISSED', 'UNPUBLISHED') NOT NULL DEFAULT 'OPEN',
  `resolution` VARCHAR(250) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `resolvedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  INDEX `PortfolioReport_status_createdAt_idx` (`status`, `createdAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `AdminAudit` (
  `id` CHAR(36) NOT NULL,
  `actorId` CHAR(36) NOT NULL,
  `action` VARCHAR(60) NOT NULL,
  `target` CHAR(36) NOT NULL,
  `note` VARCHAR(250) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `AdminAudit_createdAt_idx` (`createdAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ModerationHold` (
  `analysisId` CHAR(36) NOT NULL,
  `reportId` CHAR(36) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`analysisId`),
  CONSTRAINT `ModerationHold_analysisId_fkey` FOREIGN KEY (`analysisId`) REFERENCES `EvidenceAnalysis`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
