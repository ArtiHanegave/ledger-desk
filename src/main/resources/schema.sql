CREATE TABLE IF NOT EXISTS wallets (
 id INT PRIMARY KEY,
 label VARCHAR(60) NOT NULL,
 opening BIGINT NOT NULL,
 balance BIGINT NOT NULL CHECK (balance >= 0)
);
CREATE TABLE IF NOT EXISTS transfers (
 ref VARCHAR(40) PRIMARY KEY,
 request_key VARCHAR(80) NOT NULL UNIQUE,
 sender INT NOT NULL REFERENCES wallets(id),
 recipient INT NOT NULL REFERENCES wallets(id),
 paise BIGINT NOT NULL CHECK (paise > 0),
 reversal VARCHAR(40) UNIQUE REFERENCES transfers(ref),
 created BIGINT NOT NULL,
 CHECK (sender <> recipient)
);
CREATE TABLE IF NOT EXISTS postings (
 ref VARCHAR(40) NOT NULL REFERENCES transfers(ref),
 wallet INT NOT NULL REFERENCES wallets(id),
 delta BIGINT NOT NULL,
 PRIMARY KEY (ref, wallet)
);

CREATE TABLE IF NOT EXISTS comparisons (
 run_id VARCHAR(36) PRIMARY KEY,
 title VARCHAR(80) NOT NULL,
 author VARCHAR(32) NOT NULL,
 created BIGINT NOT NULL,
 row_count INT NOT NULL,
 differences INT NOT NULL,
 results LONGTEXT NOT NULL
);
