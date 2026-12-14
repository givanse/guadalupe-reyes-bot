DELETE FROM `aliases` WHERE `rowid` <> (SELECT `a`.`rowid` FROM `aliases` AS `a` WHERE `a`.`phone` = `aliases`.`phone` ORDER BY `a`.`created_at` DESC, `a`.`rowid` DESC LIMIT 1);--> statement-breakpoint
CREATE UNIQUE INDEX `aliases_phone_unique` ON `aliases` (`phone`);
