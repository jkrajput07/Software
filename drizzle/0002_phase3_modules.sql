ALTER TABLE `data_entries` ADD `website_id` text REFERENCES websites(id);--> statement-breakpoint
ALTER TABLE `data_entries` ADD `website_name` text;--> statement-breakpoint
ALTER TABLE `data_entries` ADD `entry_category` text DEFAULT 'investors_data' NOT NULL;--> statement-breakpoint
ALTER TABLE `data_entries` ADD `custom_category` text;--> statement-breakpoint
ALTER TABLE `data_entries` ADD `record_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `data_entries` ADD `entry_date` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `data_entries` ADD `tracking_status` text DEFAULT 'completed' NOT NULL;--> statement-breakpoint
CREATE INDEX `data_entries_website_idx` ON `data_entries` (`website_id`);--> statement-breakpoint
CREATE INDEX `data_entries_category_idx` ON `data_entries` (`entry_category`);--> statement-breakpoint
CREATE INDEX `data_entries_date_idx` ON `data_entries` (`entry_date`);--> statement-breakpoint
ALTER TABLE `software` ADD `hosting` text DEFAULT 'live' NOT NULL;--> statement-breakpoint
ALTER TABLE `software` ADD `domain` text;--> statement-breakpoint
ALTER TABLE `software` ADD `tech_stack` text;--> statement-breakpoint
ALTER TABLE `software` ADD `server_ip` text;--> statement-breakpoint
ALTER TABLE `software` ADD `server_os` text;--> statement-breakpoint
ALTER TABLE `software` ADD `server_specs` text;--> statement-breakpoint
ALTER TABLE `software` ADD `server_health_status` text DEFAULT 'healthy' NOT NULL;--> statement-breakpoint
ALTER TABLE `software` ADD `server_health_notes` text;--> statement-breakpoint
ALTER TABLE `software` ADD `build_command` text;--> statement-breakpoint
ALTER TABLE `software` ADD `github_visibility` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `software` ADD `github_repo` text;--> statement-breakpoint
ALTER TABLE `software` ADD `github_branch` text;--> statement-breakpoint
ALTER TABLE `software` ADD `server_details_enc` text;--> statement-breakpoint
ALTER TABLE `software` ADD `db_config_enc` text;--> statement-breakpoint
ALTER TABLE `software` ADD `apis_config_enc` text;--> statement-breakpoint
ALTER TABLE `software` ADD `mail_config_enc` text;--> statement-breakpoint
ALTER TABLE `software` ADD `github_secrets_enc` text;--> statement-breakpoint
CREATE INDEX `software_hosting_idx` ON `software` (`hosting`);--> statement-breakpoint
CREATE INDEX `software_health_idx` ON `software` (`server_health_status`);