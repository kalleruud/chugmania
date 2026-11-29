ALTER TABLE `tracks` ADD `author_id` text;--> statement-breakpoint
UPDATE `tracks` SET `author_id` = 'Nadeo' WHERE `game` = 'turbo' AND `author` = 'Nadeo';
