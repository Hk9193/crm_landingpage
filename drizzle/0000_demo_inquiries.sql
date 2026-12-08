CREATE TABLE `demo_inquiries` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `company` text NOT NULL,
  `email` text NOT NULL,
  `message` text DEFAULT '' NOT NULL,
  `created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `demo_inquiries_email_time` ON `demo_inquiries` (`email`,`created_at`);
