# Talent Growth — Logical Database Schema

**Status:** implementation blueprint, not an executable Prisma migration. MySQL + Prisma. P0 tables first; P1 extensions marked. IDs proposed as application-generated UUID strings (CHAR(36)); timestamps UTC DATETIME(3). Use utf8mb4, InnoDB, explicit unique/FK constraints and Decimal for metrics/cost. Each table has id, createdAt, updatedAt unless noted. FK names use suffix Id. JSON only for flexible payloads/config, not core searchable relationships.

## P0 table inventory
| Table | Key fields (in addition to common fields) | Constraints/indexes |
|---|---|---|
| User | email, passwordHash nullable, status, emailVerifiedAt | unique normalized email; status |
| OAuthIdentity | userId, provider, subject | unique provider+subject |
| Role | key, label | unique key |
| UserRole | userId, roleId | unique pair |
| RefreshSession | userId, familyId, tokenHash, expiresAt, revokedAt, replacedById | unique tokenHash; familyId; userId |
| VerificationToken | userId, purpose, tokenHash, expiresAt, consumedAt | unique tokenHash; userId+purpose |
| ProfessionalProfile | userId, headline, bio, slug, location, visibility, version | unique userId and slug |
| Industry | name, slug, active | unique slug |
| Profession | industryId, name, slug, active | unique industryId+slug |
| Specialization | professionId, name, slug | unique professionId+slug |
| ProfileProfession | profileId, professionId, specializationId nullable, primaryFlag | unique profileId+professionId; enforce single primary in transaction |
| Experience | profileId, organization, title, startDate, endDate, description, visibility | profileId+startDate |
| Education | profileId, institution, qualification, dates, visibility | profileId |
| Certification | profileId, title, issuer, issuedAt, credentialUrl, visibility | profileId |
| ProfileLink | profileId, label, url, visibility | profileId |
| CareerGoal | profileId, targetRole, description, status | profileId |
| SkillCategory | name, slug | unique slug |
| Skill | categoryId, name, normalizedName, active, mergedIntoId nullable | unique normalizedName |
| SkillAlias | skillId, normalizedAlias | unique normalizedAlias |
| TaxonomySuggestion | userId, type, label, status, reviewedById | status+createdAt |
| ProjectFieldDefinition | professionId, key, label, fieldType, optionsJson, required, active | unique professionId+key |
| ProjectCategory | name, slug, active | unique slug |
| Project | ownerId, professionId, categoryId nullable, title, description, contribution, dates, status, visibility, featured, customFieldsJson, version | ownerId+status; visibility+status |
| ProjectEvidence | projectId nullable (resume may be profile-owned), ownerId, kind, currentVersionId nullable, visibility, state, externalUrl nullable | ownerId; projectId+state |
| EvidenceVersion | evidenceId, versionNo, assetId, publicId, resourceType, deliveryType, mime, sizeBytes, checksum, validationState, consentAt, deletedAt | unique evidenceId+versionNo; unique assetId nullable |
| EvidenceLocator | evidenceVersionId, kind, page nullable, startMs/endMs nullable, excerpt nullable, regionJson nullable | evidenceVersionId |
| ProfileSkill | profileId, skillId, selfDeclared, status, approvedAt | unique profileId+skillId |
| ProjectSkill | projectId, skillId, approvedAt | unique projectId+skillId |
| SkillEvidence | projectSkillId, locatorId, supportStatus, approvalState, approvedById | unique projectSkillId+locatorId |
| Achievement | profileId, projectId nullable, label, metricValue Decimal nullable, unit, baseline Decimal nullable, period, locatorId nullable, sourceStatus, approvalState, visibility | projectId; profileId |
| CaseStudy | projectId, revisionNo, contentJson, reviewState, format, approvedAt, sourceManifestJson | unique projectId+revisionNo |
| Portfolio | profileId, currentRevisionId nullable, templateKey, themeJson, version | unique profileId |
| PortfolioSection | portfolioId, sectionType, position, configJson | portfolioId+position |
| PortfolioRevision | portfolioId, revisionNo, snapshotJson, publishedAt, revokedAt | unique portfolioId+revisionNo |
| PortfolioRevisionEvidence | revisionId, evidenceVersionId | unique pair; reverse evidenceVersionId index |
| PortfolioReview | portfolioId, inputHash, rubricVersion, resultJson, aiResultId | portfolioId+createdAt |
| PromptVersion | task, version, contentHash | unique task+version; code-owned prompt text |
| AIJob | ownerId, task, sourceManifestJson, idempotencyKey, status, attemptCount, errorCode, startedAt, finishedAt, cancelledAt | unique idempotencyKey; ownerId+createdAt; status+createdAt |
| AIResult | jobId, schemaVersion, draftJson, reviewedJson nullable, reviewState, reviewerId, reviewedAt, version | unique jobId |
| AIUsage | jobId, attemptNo, provider, model, promptVersion, inputTokens/outputTokens nullable, estimatedCost Decimal nullable, currency, latencyMs | unique jobId+attemptNo |
| EvaluationCase | datasetVersion, task, fixtureKey, expectedJson, split | unique datasetVersion+fixtureKey |
| EvaluationRun | datasetVersion, model, promptVersion, metricsJson, status | createdAt |
| Report | reporterId nullable, targetType, targetId, reason, status, assigneeId | status+createdAt |
| ModerationAction | reportId, actorId, action, reason | reportId+createdAt |
| AuditLog | actorId nullable, action, targetType, targetId, reason, metadataJson, requestId | targetType+targetId; createdAt |
| EmailLog | userId nullable, eventKey, providerMessageId nullable, template, status, attemptCount | unique eventKey; providerMessageId |
| WebhookReceipt | provider, eventKey, receivedAt | unique provider+eventKey |
| SystemSetting | key, valueJson, version, updatedById | unique key |
| OutboxEvent | eventKey, type, payloadJson, status, nextAttemptAt, attempts | unique eventKey; status+nextAttemptAt |

## P1 additions
GrowthSnapshot(profileId, period, metricsJson); CareerDocument(ownerId, type, sourceManifestJson, contentJson, reviewState, assetId); TestimonialInvitation(projectId, tokenHash unique, expiresAt, consumedAt); Testimonial(invitationId unique, relationship, text, consentAt, approvalState); Endorsement(profileSkillId, reviewerId, status); ProjectCollaborator(projectId,userId,role, unique pair); SavedProfile(recruiterId,profileId, unique pair); Collection(ownerId,name); CollectionMember(collectionId,profileId, unique pair); ProjectBookmark(ownerId,projectId, unique pair); ReviewNote(ownerId,profileId,text); ContactRequest(senderId,recipientId,message,status); EvidenceReview(ownerId,profileId,revisionId,jobDescription,resultJson); AnalyticsEvent(portfolioId,eventType,occurredAt,dedupKey); AnalyticsDaily(portfolioId,day,eventType,count, unique triple). All owner-scoped indexes; do not retain unnecessary visitor identifiers.

```mermaid
erDiagram
 USER ||--o| PROFESSIONAL_PROFILE : owns
 USER ||--o{ PROJECT : owns
 PROJECT ||--o{ PROJECT_EVIDENCE : contains
 PROJECT_EVIDENCE ||--o{ EVIDENCE_VERSION : versions
 EVIDENCE_VERSION ||--o{ EVIDENCE_LOCATOR : locates
 PROJECT ||--o{ PROJECT_SKILL : demonstrates
 SKILL ||--o{ PROJECT_SKILL : classifies
 PROJECT_SKILL ||--o{ SKILL_EVIDENCE : supported_by
 EVIDENCE_LOCATOR ||--o{ SKILL_EVIDENCE : references
 PROFESSIONAL_PROFILE ||--o| PORTFOLIO : owns
 PORTFOLIO ||--o{ PORTFOLIO_REVISION : publishes
 PORTFOLIO_REVISION ||--o{ PORTFOLIO_REVISION_EVIDENCE : selects
 EVIDENCE_VERSION ||--o{ PORTFOLIO_REVISION_EVIDENCE : included
 USER ||--o{ AI_JOB : requests
 AI_JOB ||--o| AI_RESULT : produces
 AI_JOB ||--o{ AI_USAGE : consumes
```

## Integrity and lifecycle
- Owner consistency across evidence/project/result checked in transactions; a nullable project is allowed only for profile-owned evidence. Current pointers must reference a child of same parent. Slugs normalized, reserved names rejected. Concurrent edits use version compare-and-swap.
- Publication uses an approved immutable snapshot and explicit revision-evidence join. Public read checks active status and live source validity; deleting/restricting evidence invalidates dependent skills, case studies and public references transactionally. Revoke affected revision or republish safe snapshot; do not leave stale public data.
- FK Restrict for evidence referenced by claims and publication until invalidated; Cascade only pure joins where safe. Soft archive taxonomy; merge aliases and joins in transaction. Retention jobs purge deleted data and external assets; retain minimal audit only per policy.
- Full-text indexes on public searchable text can be added via reviewed SQL migration; filters always constrain published active profiles. MySQL version and collation must be fixed and tested before migrations.
- Prisma migration order: identity → taxonomy/profile → projects/evidence → skills/AI → publication → admin/outbox → P1. Seed roles and representative professions. No real credentials in seeds. Validate schema and migration on a clean MySQL instance; this document has not been executed.
