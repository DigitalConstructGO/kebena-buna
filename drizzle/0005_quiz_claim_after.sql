ALTER TABLE `quiz_attempt` ADD `visitor` varchar(32) NOT NULL;--> statement-breakpoint
UPDATE `quiz_attempt` SET `visitor` = `token` WHERE `visitor` = '';--> statement-breakpoint
CREATE INDEX `quiz_attempt_visitor_idx` ON `quiz_attempt` (`quiz_id`,`visitor`);--> statement-breakpoint
DROP INDEX `quiz_attempt_email_idx` ON `quiz_attempt`;--> statement-breakpoint
ALTER TABLE `quiz_attempt` MODIFY COLUMN `name` varchar(120);--> statement-breakpoint
ALTER TABLE `quiz_attempt` MODIFY COLUMN `email` varchar(255);
