CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`event_type` text NOT NULL,
	`actor` text DEFAULT 'operator' NOT NULL,
	`details` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_event_type_idx` ON `audit_logs` (`event_type`);--> statement-breakpoint
CREATE TABLE `custom_fields` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`field_name` text NOT NULL,
	`field_type` text DEFAULT 'text' NOT NULL,
	`is_encrypted` integer DEFAULT false NOT NULL,
	`value_plain` text,
	`value_enc` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `custom_fields_entity_idx` ON `custom_fields` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `data_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`entry_type` text DEFAULT 'custom' NOT NULL,
	`category` text,
	`status` text DEFAULT 'active' NOT NULL,
	`summary` text,
	`payload_enc` text,
	`is_confidential` integer DEFAULT true NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `data_entries_title_idx` ON `data_entries` (`title`);--> statement-breakpoint
CREATE INDEX `data_entries_type_idx` ON `data_entries` (`entry_type`);--> statement-breakpoint
CREATE INDEX `data_entries_status_idx` ON `data_entries` (`status`);--> statement-breakpoint
CREATE TABLE `passwords` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`category` text DEFAULT 'login' NOT NULL,
	`url` text,
	`username_enc` text,
	`secret_enc` text NOT NULL,
	`totp_seed_enc` text,
	`notes_enc` text,
	`website_id` text,
	`software_id` text,
	`last_rotated_at` integer,
	`expires_at` integer,
	`favorite` integer DEFAULT false NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`website_id`) REFERENCES `websites`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`software_id`) REFERENCES `software`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `passwords_title_idx` ON `passwords` (`title`);--> statement-breakpoint
CREATE INDEX `passwords_category_idx` ON `passwords` (`category`);--> statement-breakpoint
CREATE INDEX `passwords_website_idx` ON `passwords` (`website_id`);--> statement-breakpoint
CREATE INDEX `passwords_software_idx` ON `passwords` (`software_id`);--> statement-breakpoint
CREATE TABLE `recovery_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recovery_codes_hash_uidx` ON `recovery_codes` (`code_hash`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`status` text DEFAULT 'pending_mfa' NOT NULL,
	`last_activity_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`locked_at` integer,
	`user_agent` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_uidx` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_status_idx` ON `sessions` (`status`);--> statement-breakpoint
CREATE TABLE `software` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`vendor` text,
	`version` text,
	`category` text,
	`license_type` text DEFAULT 'subscription' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`seats_total` integer DEFAULT 1 NOT NULL,
	`seats_used` integer DEFAULT 0 NOT NULL,
	`cost_cents` integer,
	`billing_cycle` text,
	`renewal_date` integer,
	`assigned_to` text,
	`license_key_enc` text,
	`notes_enc` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `software_name_idx` ON `software` (`name`);--> statement-breakpoint
CREATE INDEX `software_status_idx` ON `software` (`status`);--> statement-breakpoint
CREATE INDEX `software_vendor_idx` ON `software` (`vendor`);--> statement-breakpoint
CREATE TABLE `vault_config` (
	`id` integer PRIMARY KEY NOT NULL,
	`workspace_name` text DEFAULT 'OpsVault Control Center' NOT NULL,
	`password_hash` text NOT NULL,
	`kdf_salt` text NOT NULL,
	`kdf_params` text NOT NULL,
	`wrapped_dek` text NOT NULL,
	`totp_secret_enc` text NOT NULL,
	`totp_enabled` integer DEFAULT false NOT NULL,
	`totp_verified_at` integer,
	`last_totp_step` integer,
	`auto_lock_minutes` integer DEFAULT 15 NOT NULL,
	`setup_completed` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `websites` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`environment` text DEFAULT 'production' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`category` text,
	`hosting_provider` text,
	`registrar` text,
	`ssl_expires_at` integer,
	`domain_expires_at` integer,
	`admin_url` text,
	`notes_enc` text,
	`api_key_enc` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `websites_name_idx` ON `websites` (`name`);--> statement-breakpoint
CREATE INDEX `websites_status_idx` ON `websites` (`status`);--> statement-breakpoint
CREATE INDEX `websites_env_idx` ON `websites` (`environment`);