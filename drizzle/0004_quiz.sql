CREATE TABLE `quiz` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(80) NOT NULL,
	`level_id` int NOT NULL,
	`title` json NOT NULL,
	`intro` json,
	`image` varchar(255),
	`pass_percent` tinyint NOT NULL DEFAULT 70,
	`question_count` smallint,
	`time_limit_minutes` smallint,
	`max_attempts` smallint,
	`retry_wait_minutes` smallint NOT NULL DEFAULT 0,
	`shuffle` boolean NOT NULL DEFAULT true,
	`show_answers_on_pass` boolean NOT NULL DEFAULT true,
	`reward_text` json,
	`cafe_code` varchar(64),
	`reward_kind` varchar(24),
	`reward_value` decimal(14,2),
	`reward_applies_to` json,
	`reward_max_amount` decimal(14,2),
	`reward_min_order` decimal(14,2),
	`reward_valid_days` smallint,
	`sort_order` smallint NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_by` varchar(255),
	`updated_by` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP(3) on update CURRENT_TIMESTAMP(3),
	`deleted_at` datetime,
	`deleted_by` varchar(255),
	CONSTRAINT `quiz_id` PRIMARY KEY(`id`),
	CONSTRAINT `quiz_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `quiz_attempt` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`token` varchar(32) NOT NULL,
	`quiz_id` int NOT NULL,
	`name` varchar(120) NOT NULL,
	`email` varchar(255) NOT NULL,
	`locale` varchar(8) NOT NULL,
	`questions` json NOT NULL,
	`answers` json,
	`earned` json,
	`score` decimal(8,2),
	`max_score` decimal(8,2),
	`percent` decimal(5,2),
	`passed` boolean,
	`started_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`deadline` datetime,
	`submitted_at` datetime,
	CONSTRAINT `quiz_attempt_id` PRIMARY KEY(`id`),
	CONSTRAINT `quiz_attempt_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `quiz_certificate` (
	`id` int AUTO_INCREMENT NOT NULL,
	`number` varchar(20) NOT NULL,
	`token` varchar(32) NOT NULL,
	`attempt_id` bigint unsigned NOT NULL,
	`quiz_id` int NOT NULL,
	`name` varchar(120) NOT NULL,
	`email` varchar(255) NOT NULL,
	`locale` varchar(8) NOT NULL,
	`quiz_title` json NOT NULL,
	`level_name` json NOT NULL,
	`percent` decimal(5,2) NOT NULL,
	`reward_text` json,
	`cafe_code` varchar(64),
	`discount_code_id` int,
	`issued_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`revoked_at` datetime,
	`revoked_reason` varchar(255),
	`revoked_by` varchar(255),
	CONSTRAINT `quiz_certificate_id` PRIMARY KEY(`id`),
	CONSTRAINT `quiz_certificate_number_unique` UNIQUE(`number`),
	CONSTRAINT `quiz_certificate_token_unique` UNIQUE(`token`),
	CONSTRAINT `quiz_certificate_attempt_id_unique` UNIQUE(`attempt_id`),
	CONSTRAINT `quiz_certificate_person_uq` UNIQUE(`quiz_id`,`email`)
);
--> statement-breakpoint
CREATE TABLE `quiz_level` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` json NOT NULL,
	`description` json,
	`sort_order` smallint NOT NULL DEFAULT 0,
	`status` boolean NOT NULL DEFAULT true,
	`deleted_at` datetime,
	`deleted_by` varchar(255),
	CONSTRAINT `quiz_level_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_option` (
	`id` int AUTO_INCREMENT NOT NULL,
	`question_id` int NOT NULL,
	`slot` varchar(1) NOT NULL,
	`text` json,
	`is_correct` boolean NOT NULL DEFAULT false,
	CONSTRAINT `quiz_option_id` PRIMARY KEY(`id`),
	CONSTRAINT `quiz_option_slot_uq` UNIQUE(`question_id`,`slot`)
);
--> statement-breakpoint
CREATE TABLE `quiz_question` (
	`id` int AUTO_INCREMENT NOT NULL,
	`quiz_id` int NOT NULL,
	`type` varchar(24) NOT NULL,
	`prompt` json NOT NULL,
	`explanation` json,
	`image` varchar(255),
	`points` smallint NOT NULL DEFAULT 1,
	`partial_credit` boolean NOT NULL DEFAULT false,
	`sort_order` smallint NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_by` varchar(255),
	`updated_by` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP(3) on update CURRENT_TIMESTAMP(3),
	`deleted_at` datetime,
	`deleted_by` varchar(255),
	CONSTRAINT `quiz_question_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `quiz` ADD CONSTRAINT `quiz_level_id_quiz_level_id_fk` FOREIGN KEY (`level_id`) REFERENCES `quiz_level`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz` ADD CONSTRAINT `quiz_created_by_user_id_fk` FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz` ADD CONSTRAINT `quiz_updated_by_user_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz` ADD CONSTRAINT `quiz_deleted_by_user_id_fk` FOREIGN KEY (`deleted_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_attempt` ADD CONSTRAINT `quiz_attempt_quiz_id_quiz_id_fk` FOREIGN KEY (`quiz_id`) REFERENCES `quiz`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_attempt_id_quiz_attempt_id_fk` FOREIGN KEY (`attempt_id`) REFERENCES `quiz_attempt`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_quiz_id_quiz_id_fk` FOREIGN KEY (`quiz_id`) REFERENCES `quiz`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_discount_code_id_discount_code_id_fk` FOREIGN KEY (`discount_code_id`) REFERENCES `discount_code`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_certificate` ADD CONSTRAINT `quiz_certificate_revoked_by_user_id_fk` FOREIGN KEY (`revoked_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_level` ADD CONSTRAINT `quiz_level_deleted_by_user_id_fk` FOREIGN KEY (`deleted_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_option` ADD CONSTRAINT `quiz_option_question_id_quiz_question_id_fk` FOREIGN KEY (`question_id`) REFERENCES `quiz_question`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_quiz_id_quiz_id_fk` FOREIGN KEY (`quiz_id`) REFERENCES `quiz`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_created_by_user_id_fk` FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_updated_by_user_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quiz_question` ADD CONSTRAINT `quiz_question_deleted_by_user_id_fk` FOREIGN KEY (`deleted_by`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `quiz_level_idx` ON `quiz` (`level_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `quiz_attempt_email_idx` ON `quiz_attempt` (`quiz_id`,`email`);--> statement-breakpoint
CREATE INDEX `quiz_attempt_started_idx` ON `quiz_attempt` (`started_at`);--> statement-breakpoint
CREATE INDEX `quiz_question_quiz_idx` ON `quiz_question` (`quiz_id`,`sort_order`);