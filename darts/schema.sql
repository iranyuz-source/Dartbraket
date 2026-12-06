-- در phpMyAdmin: دیتابیس را انتخاب کنید ← Import ← همین فایل
SET NAMES utf8mb4;

CREATE TABLE admins (
  id        INT UNSIGNED NOT NULL PRIMARY KEY,
  username  VARCHAR(50)  NOT NULL UNIQUE,
  pass_hash VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE login_attempts (
  ip VARCHAR(45) NOT NULL,
  at INT UNSIGNED NOT NULL,
  KEY (ip, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leagues (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  stage_count TINYINT UNSIGNED NOT NULL DEFAULT 3,
  best_of     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  points      VARCHAR(500) NOT NULL,
  is_public   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- بازیکنان بین همهٔ مراحل و لیگ‌ها مشترک‌اند
CREATE TABLE players (
  id       INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name     VARCHAR(40) NOT NULL,
  name_key VARCHAR(80) NOT NULL,
  UNIQUE KEY (name_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE stages (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  league_id  INT UNSIGNED NOT NULL,
  stage_no   TINYINT UNSIGNED NOT NULL,
  title      VARCHAR(80) NOT NULL DEFAULT '',
  state      MEDIUMTEXT  NOT NULL,          -- کل مسابقه (گروه‌ها، نتایج، براکت)
  finalized  TINYINT(1)  NOT NULL DEFAULT 0,
  version    INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY (league_id, stage_no),
  FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stage_results (
  stage_id   INT UNSIGNED NOT NULL,
  player_id  INT UNSIGNED NOT NULL,
  final_rank TINYINT UNSIGNED NOT NULL,
  seed       TINYINT UNSIGNED NOT NULL,
  played     TINYINT UNSIGNED NOT NULL,
  won        TINYINT UNSIGNED NOT NULL,
  lost       TINYINT UNSIGNED NOT NULL,
  lf         SMALLINT UNSIGNED NOT NULL,
  la         SMALLINT UNSIGNED NOT NULL,
  h180       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  best_co    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (stage_id, player_id),
  FOREIGN KEY (stage_id) REFERENCES stages(id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
