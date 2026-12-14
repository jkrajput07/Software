PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_websites` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`environment` text DEFAULT 'production' NOT NULL,
	`status` text DEFAULT 'live' NOT NULL,
	`tech_stack` text,
	`primary_email` text,
	`category` text,
	`hosting_provider` text,
	`registrar` text,
	`ssl_expires_at` integer,
	`domain_expires_at` integer,
	`admin_url` text,
	`cloudflare_tunnel_id` text,
	`github_visibility` text DEFAULT 'none' NOT NULL,
	`github_repo` text,
	`github_branch` text,
	`admin_creds_enc` text,
	`db_config_enc` text,
	`cpanel_config_enc` text,
	`mail_config_enc` text,
	`cloudflare_config_enc` text,
	`github_secrets_enc` text,
	`notes_enc` text,
	`api_key_enc` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_websites`("id", "name", "url", "environment", "status", "tech_stack", "primary_email", "category", "hosting_provider", "registrar", "ssl_expires_at", "domain_expires_at", "admin_url", "cloudflare_tunnel_id", "github_visibility", "github_repo", "github_branch", "admin_creds_enc", "db_config_enc", "cpanel_config_enc", "mail_config_enc", "cloudflare_config_enc", "github_secrets_enc", "notes_enc", "api_key_enc", "tags", "created_at", "updated_at") SELECT "id", "name", "url", "environment", "status", "tech_stack", "primary_email", "category", "hosting_provider", "registrar", "ssl_expires_at", "domain_expires_at", "admin_url", "cloudflare_tunnel_id", "github_visibility", "github_repo", "github_branch", "admin_creds_enc", "db_config_enc", "cpanel_config_enc", "mail_config_enc", "cloudflare_config_enc", "github_secrets_enc", "notes_enc", "api_key_enc", "tags", "created_at", "updated_at" FROM `websites`;--> statement-breakpoint
DROP TABLE `websites`;--> statement-breakpoint
ALTER TABLE `__new_websites` RENAME TO `websites`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `websites_name_idx` ON `websites` (`name`);--> statement-breakpoint
CREATE INDEX `websites_status_idx` ON `websites` (`status`);--> statement-breakpoint
CREATE INDEX `websites_env_idx` ON `websites` (`environment`);--> statement-breakpoint
CREATE INDEX `websites_domain_exp_idx` ON `websites` (`domain_expires_at`);--> statement-breakpoint
CREATE INDEX `websites_ssl_exp_idx` ON `websites` (`ssl_expires_at`);