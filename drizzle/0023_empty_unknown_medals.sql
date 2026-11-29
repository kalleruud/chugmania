UPDATE `tracks` SET
  `author_medal_ms` = NULLIF(`author_medal_ms`, 0),
  `gold_medal_ms` = NULLIF(`gold_medal_ms`, 0),
  `silver_medal_ms` = NULLIF(`silver_medal_ms`, 0),
  `bronze_medal_ms` = NULLIF(`bronze_medal_ms`, 0);
