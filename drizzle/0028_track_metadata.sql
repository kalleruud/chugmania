CREATE TABLE `track_metadata` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` integer,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	`track` text NOT NULL,
	`status` text NOT NULL,
	`failure_reason` text,
	`source_url` text,
	`route_version` integer NOT NULL,
	`race_time_ms` integer,
	`respawns` integer,
	`length_m` integer,
	`top_speed_kmh` integer,
	FOREIGN KEY (`track`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `track_metadata_track_unique` ON `track_metadata` (`track`);--> statement-breakpoint
CREATE TABLE `track_route_points` (
	`track` text NOT NULL,
	`seq` integer NOT NULL,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`z` real NOT NULL,
	`distance_m` real NOT NULL,
	`kind` text NOT NULL,
	PRIMARY KEY(`track`, `seq`),
	FOREIGN KEY (`track`) REFERENCES `track_metadata`(`track`) ON UPDATE no action ON DELETE cascade
);
