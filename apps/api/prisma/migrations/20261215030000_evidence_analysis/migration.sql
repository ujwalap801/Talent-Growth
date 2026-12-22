CREATE TABLE `EvidenceAnalysis` (
  `id` CHAR(36) NOT NULL,
  `evidenceId` CHAR(36) NOT NULL,
  `status` ENUM('QUEUED', 'PROCESSING', 'SUCCEEDED', 'FAILED') NOT NULL DEFAULT 'QUEUED',
  `attempt` INTEGER NOT NULL DEFAULT 1,
  `error` VARCHAR(250) NULL,
  `result` JSON NULL,
  `review` JSON NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `EvidenceAnalysis_evidenceId_key` (`evidenceId`),
  INDEX `EvidenceAnalysis_status_updatedAt_idx` (`status`, `updatedAt`),
  CONSTRAINT `EvidenceAnalysis_evidenceId_fkey` FOREIGN KEY (`evidenceId`) REFERENCES `ProjectEvidence`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

