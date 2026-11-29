UPDATE `tracks` SET `name` = printf('%03d', `name`) WHERE `name` GLOB '[0-9]' OR `name` GLOB '[0-9][0-9]';
