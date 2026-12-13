CREATE TABLE `excused_days` (
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	PRIMARY KEY(`member_id`, `local_date`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`time_zone` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `submissions` (
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`message_id` text NOT NULL,
	`submitted_at` integer NOT NULL,
	PRIMARY KEY(`member_id`, `local_date`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `submissions_message_id_unique` ON `submissions` (`message_id`);