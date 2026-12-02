-- Finish migrations 0004_quiz and 0005_quiz_claim_after on production (kebenanp_main).
--
-- What went wrong: the database's default charset is utf8mb3, so the quiz tables
-- were created as utf8mb3. Their varchar user columns (created_by, ...) could then
-- not reference `user`.`id` (utf8mb4), and 0004 stopped after its first foreign key.
-- 0005 then stopped at DROP INDEX quiz_attempt_email_idx, which never existed.
--
-- Safe to re-run. Run against kebenanp_main (e.g. phpMyAdmin > SQL). All quiz tables are empty,
-- but nothing here drops data.

-- New tables default to utf8mb4 from now on, so this cannot happen again.
-- (If the host refuses this line, skip it; the rest still works.)
ALTER DATABASE CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 1. Quiz tables to utf8mb4. Only the varchar columns change; json columns are
--    already utf8mb4_bin and must stay that way. 0005's nullable name/email are
--    folded in here.
ALTER TABLE `quiz_level`
	DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci,
	MODIFY `deleted_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL;

ALTER TABLE `quiz`
	DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci,
	MODIFY `slug` varchar(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `image` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `cafe_code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `reward_kind` varchar(24) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `created_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `updated_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `deleted_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL;

ALTER TABLE `quiz_question`
	DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci,
	MODIFY `type` varchar(24) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `image` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `created_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `updated_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `deleted_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL;

ALTER TABLE `quiz_option`
	DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci,
	MODIFY `slot` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;

ALTER TABLE `quiz_attempt`
	DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci,
	MODIFY `token` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `name` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `locale` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `visitor` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;

ALTER TABLE `quiz_certificate`
	DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci,
	MODIFY `number` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `token` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `name` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `locale` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
	MODIFY `cafe_code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `revoked_reason` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
	MODIFY `revoked_by` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL;

-- 2. Missing indexes from 0004 (before the foreign keys, so those reuse them).
CREATE INDEX IF NOT EXISTS `quiz_level_idx` ON `quiz` (`level_id`, `sort_order`);
CREATE INDEX IF NOT EXISTS `quiz_attempt_started_idx` ON `quiz_attempt` (`started_at`);
CREATE INDEX IF NOT EXISTS `quiz_question_quiz_idx` ON `quiz_question` (`quiz_id`, `sort_order`);
-- quiz_level_idx now backs the level foreign key; drop the index MariaDB made for it
-- (10.11 on prod drops it by itself, newer local versions keep it).
DROP INDEX IF EXISTS `quiz_level_id_quiz_level_id_fk` ON `quiz`;

-- 3. Missing foreign keys from 0004 (quiz_level_id_quiz_level_id_fk already exists).
ALTER TABLE `quiz` ADD CONSTRAINT `quiz_created_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`created_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz` ADD CONSTRAINT `quiz_updated_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`updated_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz` ADD CONSTRAINT `quiz_deleted_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`deleted_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz_attempt` ADD CONSTRAINT `quiz_attempt_quiz_id_quiz_id_fk` FOREIGN KEY IF NOT EXISTS (`quiz_id`) REFERENCES `quiz`(`id`) ON DELETE restrict ON UPDATE no action;
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_attempt_id_quiz_attempt_id_fk` FOREIGN KEY IF NOT EXISTS (`attempt_id`) REFERENCES `quiz_attempt`(`id`) ON DELETE restrict ON UPDATE no action;
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_quiz_id_quiz_id_fk` FOREIGN KEY IF NOT EXISTS (`quiz_id`) REFERENCES `quiz`(`id`) ON DELETE restrict ON UPDATE no action;
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_discount_code_id_discount_code_id_fk` FOREIGN KEY IF NOT EXISTS (`discount_code_id`) REFERENCES `discount_code`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_revoked_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`revoked_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz_level` ADD CONSTRAINT `quiz_level_deleted_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`deleted_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz_option` ADD CONSTRAINT `quiz_option_question_id_quiz_question_id_fk` FOREIGN KEY IF NOT EXISTS (`question_id`) REFERENCES `quiz_question`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_quiz_id_quiz_id_fk` FOREIGN KEY IF NOT EXISTS (`quiz_id`) REFERENCES `quiz`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_created_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`created_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_updated_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`updated_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_deleted_by_user_id_fk` FOREIGN KEY IF NOT EXISTS (`deleted_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;

-- 4. Record 0004 and 0005 as applied, so `drizzle-kit migrate` doesn't rerun them.
INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '0f339c1ee01344100c196a43b896cb6a7bf3506c06582c76284405a0ec07097a', 1796137521508
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE `created_at` = 1796137521508);
INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '8fcd894dcf93c47a26589a163e7322d737b5f0da2759d2eadbaf00abec062229', 1796162689348
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE `created_at` = 1796162689348);
