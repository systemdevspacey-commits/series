CREATE TABLE `earnings` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`series` text NOT NULL,
	`description` text NOT NULL,
	`gross` integer NOT NULL,
	`percent` integer NOT NULL,
	`amount` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `favorites` (
	`user` text NOT NULL,
	`series` text NOT NULL,
	PRIMARY KEY(`user`, `series`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`user` text NOT NULL,
	`provider` text NOT NULL,
	`item` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`state` text NOT NULL,
	`remote` text,
	`sub` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `progress` (
	`user` text NOT NULL,
	`series` text NOT NULL,
	`episode` integer NOT NULL,
	`seconds` integer NOT NULL,
	`updated` integer NOT NULL,
	PRIMARY KEY(`user`, `series`)
);
--> statement-breakpoint
CREATE TABLE `receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`until` integer NOT NULL,
	`voided` integer DEFAULT 0 NOT NULL,
	`charge` text
);
--> statement-breakpoint
CREATE TABLE `series` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`title` text NOT NULL,
	`genre` text NOT NULL,
	`synopsis` text NOT NULL,
	`cover` text NOT NULL,
	`episodes` text NOT NULL,
	`access` text NOT NULL,
	`price` integer NOT NULL,
	`status` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
