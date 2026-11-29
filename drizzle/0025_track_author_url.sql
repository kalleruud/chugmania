ALTER TABLE `tracks` ADD `author_url` text;--> statement-breakpoint
UPDATE `tracks` SET `author_url` = 'https://players.turbo.trackmania.com/' || coalesce(`platform`, 'pc') || '/profile/Nadeo' WHERE `game` = 'turbo' AND `author` = 'Nadeo';
