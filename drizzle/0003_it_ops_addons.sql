CREATE TABLE `dependencies` (
	`id` text PRIMARY KEY NOT NULL,
	`source_type` text NOT NULL,
	`source_id` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`dependency_type` text DEFAULT 'other' NOT NULL,
	`criticality` text DEFAULT 'medium' NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `dependencies_source_idx` ON `dependencies` (`source_type`,`source_id`);--> statement-breakpoint
CREATE INDEX `dependencies_target_idx` ON `dependencies` (`target_type`,`target_id`);--> statement-breakpoint
CREATE TABLE `env_configs` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text DEFAULT 'standalone' NOT NULL,
	`entity_id` text,
	`entity_name` text,
	`filename` text NOT NULL,
	`file_format` text DEFAULT 'env' NOT NULL,
	`environment` text DEFAULT 'production' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`is_latest` integer DEFAULT true NOT NULL,
	`content_enc` text NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `env_configs_entity_idx` ON `env_configs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `env_configs_filename_idx` ON `env_configs` (`filename`);--> statement-breakpoint
CREATE INDEX `env_configs_latest_idx` ON `env_configs` (`is_latest`);--> statement-breakpoint
CREATE TABLE `hardware_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`asset_tag` text,
	`asset_type` text DEFAULT 'server' NOT NULL,
	`serial_number` text,
	`manufacturer` text,
	`model` text,
	`ip_address` text,
	`location` text,
	`assigned_to` text,
	`status` text DEFAULT 'active' NOT NULL,
	`warranty_expires_at` integer,
	`specs_json` text,
	`notes_enc` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `hardware_assets_name_idx` ON `hardware_assets` (`name`);--> statement-breakpoint
CREATE INDEX `hardware_assets_type_idx` ON `hardware_assets` (`asset_type`);--> statement-breakpoint
CREATE INDEX `hardware_assets_status_idx` ON `hardware_assets` (`status`);--> statement-breakpoint
CREATE TABLE `incident_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text DEFAULT 'global' NOT NULL,
	`entity_id` text,
	`entity_name` text,
	`title` text NOT NULL,
	`category` text DEFAULT 'maintenance' NOT NULL,
	`severity` text DEFAULT 'info' NOT NULL,
	`status` text DEFAULT 'resolved' NOT NULL,
	`occurred_at` integer NOT NULL,
	`resolved_at` integer,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `incident_logs_entity_idx` ON `incident_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `incident_logs_occurred_idx` ON `incident_logs` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `incident_logs_severity_idx` ON `incident_logs` (`severity`);--> statement-breakpoint
CREATE INDEX `incident_logs_category_idx` ON `incident_logs` (`category`);--> statement-breakpoint
CREATE TABLE `licenses` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`vendor` text,
	`license_key_enc` text,
	`seats_total` integer DEFAULT 1 NOT NULL,
	`seats_used` integer DEFAULT 0 NOT NULL,
	`cost_cents` integer,
	`billing_cycle` text DEFAULT 'annual' NOT NULL,
	`expires_at` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`software_id` text,
	`notes_enc` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`software_id`) REFERENCES `software`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `licenses_name_idx` ON `licenses` (`name`);--> statement-breakpoint
CREATE INDEX `licenses_status_idx` ON `licenses` (`status`);--> statement-breakpoint
CREATE INDEX `licenses_expires_idx` ON `licenses` (`expires_at`);--> statement-breakpoint
CREATE TABLE `runbooks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`category` text DEFAULT 'recovery' NOT NULL,
	`severity` text DEFAULT 'routine' NOT NULL,
	`summary` text,
	`steps_markdown` text DEFAULT '' NOT NULL,
	`commands_json` text DEFAULT '[]' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`website_id` text,
	`software_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`website_id`) REFERENCES `websites`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`software_id`) REFERENCES `software`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `runbooks_title_idx` ON `runbooks` (`title`);--> statement-breakpoint
CREATE INDEX `runbooks_category_idx` ON `runbooks` (`category`);--> statement-breakpoint
CREATE INDEX `runbooks_severity_idx` ON `runbooks` (`severity`);--> statement-breakpoint
CREATE TABLE `ssh_vpn_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`profile_type` text DEFAULT 'ssh' NOT NULL,
	`host` text NOT NULL,
	`port` integer DEFAULT 22 NOT NULL,
	`username_enc` text,
	`auth_type` text DEFAULT 'key' NOT NULL,
	`private_key_enc` text,
	`passphrase_enc` text,
	`vpn_config_enc` text,
	`jump_host` text,
	`notes_enc` text,
	`website_id` text,
	`software_id` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`website_id`) REFERENCES `websites`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`software_id`) REFERENCES `software`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `ssh_vpn_profiles_name_idx` ON `ssh_vpn_profiles` (`name`);--> statement-breakpoint
CREATE INDEX `ssh_vpn_profiles_type_idx` ON `ssh_vpn_profiles` (`profile_type`);