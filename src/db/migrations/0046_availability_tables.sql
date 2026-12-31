CREATE TABLE "availabilities" (
	"club_id" integer NOT NULL,
	"player_id" text NOT NULL,
	"day" date NOT NULL,
	"can_play" boolean NOT NULL,
	"entered_by_player_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "availabilities_club_id_player_id_day_pk" PRIMARY KEY("club_id","player_id","day")
);
--> statement-breakpoint
CREATE TABLE "availability_email_opt_outs" (
	"club_id" integer NOT NULL,
	"player_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "availability_email_opt_outs_club_id_player_id_pk" PRIMARY KEY("club_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "availability_emails" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_id" integer NOT NULL,
	"player_id" text NOT NULL,
	"resend_id" text NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "availability_request_days" (
	"request_id" integer NOT NULL,
	"day" date NOT NULL,
	CONSTRAINT "availability_request_days_request_id_day_pk" PRIMARY KEY("request_id","day")
);
--> statement-breakpoint
CREATE TABLE "availability_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"club_id" integer NOT NULL,
	"created_by_player_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "availabilities" ADD CONSTRAINT "availabilities_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availabilities" ADD CONSTRAINT "availabilities_player_id_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availabilities" ADD CONSTRAINT "availabilities_entered_by_player_id_user_id_fk" FOREIGN KEY ("entered_by_player_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_email_opt_outs" ADD CONSTRAINT "availability_email_opt_outs_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_email_opt_outs" ADD CONSTRAINT "availability_email_opt_outs_player_id_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_emails" ADD CONSTRAINT "availability_emails_request_id_availability_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."availability_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_emails" ADD CONSTRAINT "availability_emails_player_id_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_request_days" ADD CONSTRAINT "availability_request_days_request_fk" FOREIGN KEY ("request_id") REFERENCES "public"."availability_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_requests" ADD CONSTRAINT "availability_requests_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_requests" ADD CONSTRAINT "availability_requests_created_by_player_id_user_id_fk" FOREIGN KEY ("created_by_player_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;