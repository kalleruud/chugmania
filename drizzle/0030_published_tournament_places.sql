PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tournament_players` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` integer,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	`tournament` text NOT NULL,
	`user` text NOT NULL,
	`group_id` text,
	`published_rank` integer,
	`admission` integer NOT NULL,
	`rating` integer NOT NULL,
	`global_rank` integer,
	FOREIGN KEY (`tournament`) REFERENCES `tournaments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tournament`,`group_id`) REFERENCES `tournament_groups`(`tournament`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tournament_player_group" CHECK("__new_tournament_players"."group_id" IS NOT NULL OR "__new_tournament_players"."published_rank" IS NOT NULL),
	CONSTRAINT "tournament_published_rank" CHECK("__new_tournament_players"."published_rank" IS NULL OR (typeof("__new_tournament_players"."published_rank") = 'integer' AND "__new_tournament_players"."published_rank" > 0))
);
--> statement-breakpoint
INSERT INTO `__new_tournament_players`("id", "updated_at", "created_at", "deleted_at", "tournament", "user", "group_id", "admission", "rating", "global_rank") SELECT "id", "updated_at", "created_at", "deleted_at", "tournament", "user", "group_id", "admission", "rating", "global_rank" FROM `tournament_players`;--> statement-breakpoint
DROP TABLE `tournament_players`;--> statement-breakpoint
ALTER TABLE `__new_tournament_players` RENAME TO `tournament_players`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_participant` ON `tournament_players` (`tournament`,`user`);