CREATE TABLE `PortfolioPublication` (
  `userId` CHAR(36) NOT NULL,
  `analysisId` CHAR(36) NOT NULL,
  `snapshot` JSON NOT NULL,
  `publishedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`userId`),
  INDEX `PortfolioPublication_analysisId_idx` (`analysisId`),
  CONSTRAINT `PortfolioPublication_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `ProfessionalProfile`(`userId`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `PortfolioPublication_analysisId_fkey` FOREIGN KEY (`analysisId`) REFERENCES `EvidenceAnalysis`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
