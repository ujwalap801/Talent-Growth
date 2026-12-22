CREATE TABLE `GoogleIdentity` (
  `subject` VARCHAR(255) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  PRIMARY KEY (`subject`),
  UNIQUE INDEX `GoogleIdentity_userId_key` (`userId`),
  CONSTRAINT `GoogleIdentity_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
