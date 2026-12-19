CREATE TABLE `user_achievements` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` integer,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	`user` text NOT NULL,
	`achievement` text NOT NULL,
	`earned_at` integer NOT NULL,
	FOREIGN KEY (`user`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "user_achievement_type" CHECK("user_achievements"."achievement" IN ('noob', 'royal_world_champion', 'lance_stroll', 'hall_of_chug', 'world_champion', 'kimi_chugonelli', 'charles_lechug', 'fernando_chuglonso', 'chug_norris', 'max_chugstappen', 'chugger', 'chugster', 'chugtender', 'chugmaniac'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_achievement` ON `user_achievements` (`user`,`achievement`);