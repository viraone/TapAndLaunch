import type { ChangeEdit, ClientChangeStatus } from "@/lib/client-requests/changes-types";
import type { ClientFlyerCaptionChoice, ClientFlyerCaptionSource, ClientFlyerJobStatus } from "@/lib/client-requests/flyer-types";
import type { AnalyticsEventType, AppReportReason, AppStatus, BillingInterval, BlockType, ClientReplyStatus, ClientRequestFile, ClientRequestStatus, CustomDomainStatus, DomainOrderStatus, DomainVerificationRecord, ManifestConfig, OrderStatus, OrganizationBranding, PaymentMethod, RefundStatus, Role, ScheduleVisitStatus, ShippingAddress, ShippingRate, ThemeConfig } from "./database";
import type { BlockConfig, FuelGrade, HappyHourWindow, OpeningPeriod, VeganItem } from "./blocks";

// `Relationships`/`Views`/`Functions` below are required by supabase-js's
// `GenericTable`/`GenericSchema` constraints (see
// node_modules/@supabase/supabase-js/src/lib/rest/types/common/common.ts) —
// omitting them doesn't error, it just makes every query resolve to `never`.
// Left empty here: nothing in this schema uses PostgREST embedded-resource
// typing (`.select("foo(bar)")`) that depends on `Relationships`, and there
// are no views/functions yet.
export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          plan: string;
          /** Google Maps features (Live food, Gas prices); a platform admin switches them on. */
          maps_enabled: boolean;
          branding: OrganizationBranding;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["organizations"]["Row"]> & {
          name: string;
          slug: string;
        };
        Update: Partial<Database["public"]["Tables"]["organizations"]["Row"]>;
        Relationships: [];
      };
      app_code_versions: {
        Row: {
          id: string;
          app_id: string;
          version: number;
          files: Record<string, string>;
          prompt: string | null;
          summary: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["app_code_versions"]["Row"]> & { app_id: string; version: number; files: Record<string, string> };
        Update: Partial<Database["public"]["Tables"]["app_code_versions"]["Row"]>;
        Relationships: [];
      };
      org_ai_keys: {
        Row: {
          organization_id: string;
          provider: "anthropic" | "openai";
          encrypted_key: string;
          key_hint: string;
          model: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["org_ai_keys"]["Row"]> & {
          organization_id: string;
          provider: "anthropic" | "openai";
          encrypted_key: string;
          key_hint: string;
          model: string;
        };
        Update: Partial<Database["public"]["Tables"]["org_ai_keys"]["Row"]>;
        Relationships: [];
      };
      ai_generations: {
        Row: { id: string; user_id: string; organization_id: string | null; kind: "describe" | "chat" | "code" | "edit" | "agent" | "inbox"; created_at: string; details: Record<string, unknown> | null };
        Insert: Partial<Database["public"]["Tables"]["ai_generations"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["ai_generations"]["Row"]>;
        Relationships: [];
      };
      org_billing: {
        Row: {
          organization_id: string;
          status: "trialing" | "active" | "past_due" | "canceled" | "complimentary";
          trial_ends_at: string | null;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          plan_interval: "month" | "year" | null;
          current_period_end: string | null;
          cancel_at_period_end: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["org_billing"]["Row"]> & { organization_id: string };
        Update: Partial<Database["public"]["Tables"]["org_billing"]["Row"]>;
        Relationships: [];
      };
      stripe_accounts: {
        Row: {
          organization_id: string;
          stripe_account_id: string;
          charges_enabled: boolean;
          details_submitted: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["stripe_accounts"]["Row"]> & {
          organization_id: string;
          stripe_account_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["stripe_accounts"]["Row"]>;
        Relationships: [];
      };
      domain_orders: {
        Row: {
          id: string;
          organization_id: string;
          /** The site it is connected to; null for a domain bought on its own (tapandlaunch.com/domains) and not yet connected. */
          app_id: string | null;
          domain: string;
          years: number;
          price_cents: number;
          renew_cents: number;
          currency: string;
          status: DomainOrderStatus;
          stripe_session_id: string | null;
          stripe_payment_intent_id: string | null;
          expires_at: string | null;
          error: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["domain_orders"]["Row"]> & {
          organization_id: string;
          domain: string;
          price_cents: number;
          renew_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["domain_orders"]["Row"]>;
        Relationships: [];
      };
      memberships: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: Role;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["memberships"]["Row"]> & {
          organization_id: string;
          user_id: string;
          role: Role;
        };
        Update: Partial<Database["public"]["Tables"]["memberships"]["Row"]>;
        Relationships: [];
      };
      apps: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          slug: string;
          status: AppStatus;
          custom_domain: string | null;
          /** 'blocks' is the block builder; 'code' is an AI-written React app shown in a sandbox. */
          kind: "blocks" | "code";
          /** For code apps: the version visitors see. */
          code_published_version: number | null;
          /** Set when an admin deletes the app; it is hidden at once and erased 30 days later. */
          deleted_at: string | null;
          deleted_by: string | null;
          /** Set when TapAndLaunch takes the app down: it isn't served anywhere and can't be published again. */
          suspended_at: string | null;
          suspended_reason: string | null;
          custom_domain_status: CustomDomainStatus | null;
          custom_domain_verification: DomainVerificationRecord[];
          /** `namesilo` when the server set the domain's DNS itself (the domain is in the platform's NameSilo account). */
          custom_domain_dns: "namesilo" | null;
          theme: ThemeConfig;
          manifest: ManifestConfig;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["apps"]["Row"]> & {
          organization_id: string;
          name: string;
          slug: string;
        };
        Update: Partial<Database["public"]["Tables"]["apps"]["Row"]>;
        Relationships: [];
      };
      platform_admins: {
        Row: { user_id: string; created_at: string };
        Insert: { user_id: string; created_at?: string };
        Update: Partial<{ user_id: string; created_at: string }>;
        Relationships: [];
      };
      app_backends: {
        Row: {
          app_id: string;
          provider: "supabase";
          url: string;
          anon_key: string;
          /** Database setup files the owner has run: path -> the content's hash when marked run. */
          applied_sql: Record<string, string>;
          connected_by: string | null;
          connected_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["app_backends"]["Row"]> & { app_id: string; url: string; anon_key: string };
        Update: Partial<Database["public"]["Tables"]["app_backends"]["Row"]>;
        Relationships: [];
      };
      admin_todos: {
        Row: {
          id: string;
          /** Set for items the board seeds from code (added once, tick kept); null for items typed in on the page. */
          key: string | null;
          title: string;
          detail: string | null;
          section: string;
          sort: number;
          created_at: string;
          done_at: string | null;
          done_by: string | null;
          /** The item this is a step of; null for an item on the list itself. */
          parent_id: string | null;
          /** Which admin board the item belongs to: "tapandlaunch" or "fitnessnav". */
          board: string;
        };
        Insert: Partial<Database["public"]["Tables"]["admin_todos"]["Row"]> & { title: string };
        Update: Partial<Database["public"]["Tables"]["admin_todos"]["Row"]>;
        Relationships: [];
      };
      app_reports: {
        Row: {
          id: string;
          app_id: string;
          reason: AppReportReason;
          details: string | null;
          contact: string | null;
          reporter_hash: string | null;
          created_at: string;
          resolved_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["app_reports"]["Row"]> & { app_id: string; reason: AppReportReason };
        Update: Partial<Database["public"]["Tables"]["app_reports"]["Row"]>;
        Relationships: [];
      };
      pages: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          path: string;
          is_home: boolean;
          position: number;
          /** Search-engine and link-preview title; falls back to the app's name when empty. */
          seo_title: string | null;
          /** Search-engine and link-preview description. */
          seo_description: string | null;
          /** Picture shown when the page is shared on social media or messaging apps. */
          share_image_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["pages"]["Row"]> & {
          app_id: string;
          name: string;
          path: string;
        };
        Update: Partial<Database["public"]["Tables"]["pages"]["Row"]>;
        Relationships: [];
      };
      blocks: {
        Row: {
          id: string;
          page_id: string;
          type: BlockType;
          position: number;
          config: BlockConfig;
          min_tier: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["blocks"]["Row"]> & {
          page_id: string;
          type: BlockType;
        };
        Update: Partial<Database["public"]["Tables"]["blocks"]["Row"]>;
        Relationships: [];
      };
      app_members: {
        Row: {
          id: string;
          app_id: string;
          email: string;
          password_hash: string;
          display_name: string | null;
          phone: string | null;
          tier: string;
          /** Set when the member clicked Unsubscribe in an email; they're skipped by the Email channel. */
          email_unsubscribed_at: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["app_members"]["Row"]> & {
          app_id: string;
          email: string;
          password_hash: string;
        };
        Update: Partial<Database["public"]["Tables"]["app_members"]["Row"]>;
        Relationships: [];
      };
      analytics_events: {
        Row: {
          id: string;
          app_id: string;
          page_id: string | null;
          member_id: string | null;
          event_type: AnalyticsEventType;
          metadata: Record<string, unknown>;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["analytics_events"]["Row"]> & {
          app_id: string;
          event_type: AnalyticsEventType;
        };
        Update: Partial<Database["public"]["Tables"]["analytics_events"]["Row"]>;
        Relationships: [];
      };
      form_submissions: {
        Row: {
          id: string;
          app_id: string;
          page_id: string | null;
          data: Record<string, string>;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["form_submissions"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["form_submissions"]["Row"]>;
        Relationships: [];
      };
      tape_submissions: {
        Row: {
          id: string;
          app_id: string;
          page_id: string | null;
          role: "feature" | "headline" | "either";
          full_name: string;
          stage_name: string;
          email: string;
          instagram: string;
          city: string;
          tape_url: string;
          bio: string;
          headshot_path: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["tape_submissions"]["Row"]> & {
          app_id: string;
          role: "feature" | "headline" | "either";
          full_name: string;
          stage_name: string;
          email: string;
          instagram: string;
          tape_url: string;
          headshot_path: string;
        };
        Update: Partial<Database["public"]["Tables"]["tape_submissions"]["Row"]>;
        Relationships: [];
      };
      tape_submission_settings: {
        Row: {
          app_id: string;
          notify_emails: string[];
        };
        Insert: Partial<Database["public"]["Tables"]["tape_submission_settings"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["tape_submission_settings"]["Row"]>;
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          app_id: string;
          member_id: string | null;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]> & {
          app_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      /** The chat's allowlist (migration 0050). Service-role routes only; never sent to a visitor except the viewer's
       * own display name and role. */
      group_chat_members: {
        Row: {
          id: string;
          app_id: string;
          /** Stored lower-case and trimmed; matched against the signed-in member's email the same way. */
          email: string;
          display_name: string;
          role: "student" | "teacher";
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["group_chat_members"]["Row"]> & {
          app_id: string;
          email: string;
          display_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["group_chat_members"]["Row"]>;
        Relationships: [];
      };
      /** One group-chat message. `author_name`/`author_role` are snapshots taken when it was sent. */
      group_chat_messages: {
        Row: {
          id: number;
          app_id: string;
          author_member_id: string | null;
          author_name: string;
          author_role: "student" | "teacher";
          body: string;
          image_path: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["group_chat_messages"]["Row"]> & {
          app_id: string;
          author_name: string;
          author_role: "student" | "teacher";
          body: string;
          image_path?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["group_chat_messages"]["Row"]> & {
          image_path?: string | null;
        };
        Relationships: [];
      };
      /** One emailed sign-in code for the group chat (migration 0051). Only the hash is stored; service-role routes
       * only, like the rest of the chat. */
      group_chat_login_codes: {
        Row: {
          id: string;
          app_id: string;
          /** Lower-case and trimmed, matching the allowlist's own normalisation. */
          email: string;
          /** SHA-256 of the code and MEMBER_SESSION_SECRET, never the plain code. */
          code_hash: string;
          expires_at: string;
          attempts: number;
          used_at: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["group_chat_login_codes"]["Row"]> & {
          app_id: string;
          email: string;
          code_hash: string;
          expires_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["group_chat_login_codes"]["Row"]>;
        Relationships: [];
      };
      openmic_push_subscriptions: {
        Row: {
          id: string;
          app_id: string;
          user_id: string;
          email: string;
          name: string;
          name_key: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["openmic_push_subscriptions"]["Row"]> & {
          app_id: string;
          user_id: string;
          email: string;
          name: string;
          name_key: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["openmic_push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      site_checks: {
        Row: {
          id: string;
          host: string;
          site: string;
          score: number | null;
          grade: string | null;
          page_count: number;
          report: Record<string, unknown>;
          fix_count: number;
          unreadable_reason: string | null;
          visitor_hash: string;
          email: string | null;
          duration_ms: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["site_checks"]["Row"]> & {
          host: string;
          site: string;
          report: Record<string, unknown>;
          visitor_hash: string;
          duration_ms: number;
        };
        Update: Partial<Database["public"]["Tables"]["site_checks"]["Row"]>;
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          description: string | null;
          price_cents: number;
          currency: string;
          image_url: string | null;
          is_active: boolean;
          position: number;
          /** null = one-time purchase; month/year = a subscription. */
          billing_interval: BillingInterval | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["products"]["Row"]> & {
          app_id: string;
          name: string;
          price_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["products"]["Row"]>;
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          app_id: string;
          member_id: string | null;
          customer_name: string;
          customer_email: string;
          status: OrderStatus;
          total_cents: number;
          /** How much of `total_cents` has gone back to the shopper (migration 0054). */
          refunded_cents: number;
          currency: string;
          /** 'request' = the merchant follows up by hand; 'stripe' = paid on Stripe's checkout page. */
          payment_method: PaymentMethod;
          stripe_checkout_session_id: string | null;
          stripe_payment_intent_id: string | null;
          paid_at: string | null;
          /** What Stripe added on top of the items once paid (migration 0046). */
          shipping_cents: number;
          tax_cents: number;
          discount_cents: number;
          shipping_name: string | null;
          shipping_address: ShippingAddress | null;
          /** Set when the cart held a recurring product: Stripe runs the renewals. */
          stripe_subscription_id: string | null;
          /** Free-form merchant labels, normalized by src/lib/orders/tags.ts (migration 0053). */
          tags: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["orders"]["Row"]> & {
          app_id: string;
          customer_name: string;
          customer_email: string;
          total_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["orders"]["Row"]>;
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          product_id: string | null;
          product_name: string;
          unit_price_cents: number;
          quantity: number;
          billing_interval: BillingInterval | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["order_items"]["Row"]> & {
          order_id: string;
          product_name: string;
          unit_price_cents: number;
          quantity: number;
        };
        Update: Partial<Database["public"]["Tables"]["order_items"]["Row"]>;
        Relationships: [];
      };
      /** Internal merchant notes on an order, append/delete only (migration 0053). */
      order_notes: {
        Row: {
          id: string;
          order_id: string;
          author_id: string | null;
          author_email: string | null;
          body: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["order_notes"]["Row"]> & {
          order_id: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["order_notes"]["Row"]>;
        Relationships: [];
      };
      /** Every refund attempt, written only by the service role (migration 0054). */
      order_refunds: {
        Row: {
          id: string;
          order_id: string;
          idempotency_key: string;
          stripe_refund_id: string | null;
          amount_cents: number;
          reason: string | null;
          status: RefundStatus;
          error_message: string | null;
          created_by: string | null;
          created_by_email: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["order_refunds"]["Row"]> & {
          order_id: string;
          idempotency_key: string;
          amount_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["order_refunds"]["Row"]>;
        Relationships: [];
      };
      /** Per-app shipping, tax and promo-code choices for the store (migration 0046). */
      store_settings: {
        Row: {
          app_id: string;
          shipping_enabled: boolean;
          shipping_rates: ShippingRate[];
          ship_to_countries: string[];
          tax_enabled: boolean;
          promo_codes_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["store_settings"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["store_settings"]["Row"]>;
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          app_id: string;
          title: string;
          description: string | null;
          location: string | null;
          starts_at: string;
          ends_at: string | null;
          capacity: number | null;
          /** Where tickets are sold (Eventbrite, the venue...). Set, the event shows a Tickets button instead of the booking form. */
          ticket_url: string | null;
          /** Optional flyer / poster image web address shown inside the event card. */
          image_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["events"]["Row"]> & {
          app_id: string;
          title: string;
          starts_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["events"]["Row"]>;
        Relationships: [];
      };
      event_managers: {
        Row: {
          id: string;
          app_id: string;
          email: string;
          user_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["event_managers"]["Row"]> & {
          app_id: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["event_managers"]["Row"]>;
        Relationships: [];
      };
      owner_ai_chat_messages: {
        Row: {
          id: string;
          app_id: string;
          role: "user" | "assistant";
          body: string;
          files: ClientRequestFile[];
          created_by: string | null;
          private_to: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["owner_ai_chat_messages"]["Row"]> & {
          app_id: string;
          role: "user" | "assistant";
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["owner_ai_chat_messages"]["Row"]>;
        Relationships: [];
      };
      client_open_items: {
        Row: {
          id: string;
          app_id: string;
          title: string;
          note: string | null;
          status: "open" | "done";
          source: "owner" | "deepseek";
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["client_open_items"]["Row"]> & {
          app_id: string;
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_open_items"]["Row"]>;
        Relationships: [];
      };
      desktop_jobs: {
        Row: {
          id: string;
          app_id: string;
          owner_id: string;
          batch_id: string;
          depth: number;
          op: "list" | "read" | "save" | "instagram" | "instagram_share" | "flyer_post" | "flyer_story";
          path: string;
          file_path: string | null;
          file_name: string | null;
          caption: string | null;
          status: "queued" | "running" | "done" | "failed";
          result: string | null;
          progress: { message: string; at: string }[];
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["desktop_jobs"]["Row"]> & {
          app_id: string;
          owner_id: string;
          batch_id: string;
          op: "list" | "read" | "save" | "instagram" | "instagram_share" | "flyer_post" | "flyer_story";
          caption?: string | null;
          progress?: { message: string; at: string }[];
        };
        Update: Partial<Database["public"]["Tables"]["desktop_jobs"]["Row"]>;
        Relationships: [];
      };
      event_performers: {
        Row: {
          id: string;
          event_id: string;
          app_id: string;
          name: string;
          role: string | null;
          bio: string | null;
          instagram: string | null;
          photo_url: string | null;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["event_performers"]["Row"]> & {
          event_id: string;
          app_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["event_performers"]["Row"]>;
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          event_id: string;
          app_id: string;
          member_id: string | null;
          customer_name: string;
          customer_email: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["bookings"]["Row"]> & {
          event_id: string;
          app_id: string;
          customer_name: string;
          customer_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["bookings"]["Row"]>;
        Relationships: [];
      };
      listings: {
        Row: {
          id: string;
          app_id: string;
          slug: string;
          record: Record<string, unknown>;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["listings"]["Row"]> & {
          app_id: string;
          slug: string;
          record: Record<string, unknown>;
        };
        Update: Partial<Database["public"]["Tables"]["listings"]["Row"]>;
        Relationships: [];
      };
      gas_stations: {
        Row: {
          id: string;
          app_id: string;
          google_place_id: string | null;
          station_name: string;
          brand: string | null;
          address: string | null;
          latitude: number;
          longitude: number;
          price_regular: number | null;
          price_midgrade: number | null;
          price_premium: number | null;
          price_diesel: number | null;
          price_updated: Partial<Record<FuelGrade, string>>;
          price_source: "google" | "user" | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["gas_stations"]["Row"]> & {
          app_id: string;
          station_name: string;
          latitude: number;
          longitude: number;
        };
        Update: Partial<Database["public"]["Tables"]["gas_stations"]["Row"]>;
        Relationships: [];
      };
      gas_fetch_cells: {
        Row: { app_id: string; cell_key: string; fetched_at: string };
        Insert: { app_id: string; cell_key: string; fetched_at?: string };
        Update: Partial<{ app_id: string; cell_key: string; fetched_at: string }>;
        Relationships: [];
      };
      gas_fetch_budget: {
        Row: { app_id: string; day: string; calls: number };
        Insert: { app_id: string; day: string; calls?: number };
        Update: Partial<{ app_id: string; day: string; calls: number }>;
        Relationships: [];
      };
      food_places: {
        Row: {
          id: string;
          app_id: string;
          google_place_id: string;
          name: string;
          address: string | null;
          latitude: number;
          longitude: number;
          primary_type: string | null;
          types: string[];
          rating: number | null;
          rating_count: number | null;
          price_level: number | null;
          opening_periods: OpeningPeriod[];
          weekday_descriptions: string[];
          utc_offset_minutes: number | null;
          business_status: string | null;
          phone_national: string | null;
          phone_international: string | null;
          website: string | null;
          popular_dishes: { name: string; emoji: string; mentions: number }[] | null;
          dishes_synced_at: string | null;
          menu_url: string | null;
          menu_embeddable: boolean | null;
          menu_checked_at: string | null;
          menu_items: { sections: { name: string; items: { name: string; price: string | null; description: string | null }[] }[] } | null;
          menu_items_source_url: string | null;
          menu_items_at: string | null;
          menu_items_status: string | null;
          menu_items_model: string | null;
          happy_hour: { windows: HappyHourWindow[] } | null;
          happy_hour_source_url: string | null;
          happy_hour_at: string | null;
          happy_hour_status: string | null;
          vegan_options: { items: VeganItem[] } | null;
          vegan_options_at: string | null;
          vegan_options_status: string | null;
          google_synced_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["food_places"]["Row"]> & {
          app_id: string;
          google_place_id: string;
          name: string;
          latitude: number;
          longitude: number;
        };
        Update: Partial<Database["public"]["Tables"]["food_places"]["Row"]>;
        Relationships: [];
      };
      fitness_studios: {
        Row: {
          id: string;
          app_id: string;
          google_place_id: string | null;
          name: string;
          kind: string;
          address: string | null;
          neighborhood: string | null;
          latitude: number | null;
          longitude: number | null;
          website: string | null;
          schedule_url: string | null;
          read_status: string | null;
          read_at: string | null;
          class_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["fitness_studios"]["Row"]> & { app_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["fitness_studios"]["Row"]>;
        Relationships: [];
      };
      fitness_classes: {
        Row: {
          id: string;
          app_id: string;
          studio_id: string;
          class_date: string;
          start_time: string;
          end_time: string | null;
          name: string;
          instructor: string | null;
          spots: string | null;
          class_type: string;
          online: boolean;
          read_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["fitness_classes"]["Row"]> & {
          app_id: string;
          studio_id: string;
          class_date: string;
          start_time: string;
          name: string;
          class_type: string;
        };
        Update: Partial<Database["public"]["Tables"]["fitness_classes"]["Row"]>;
        Relationships: [];
      };
      food_wait_reports: {
        Row: { id: string; app_id: string; place_id: string; wait_minutes: number; reported_at: string };
        Insert: { id?: string; app_id: string; place_id: string; wait_minutes: number; reported_at?: string };
        Update: Partial<{ id: string; app_id: string; place_id: string; wait_minutes: number; reported_at: string }>;
        Relationships: [];
      };
      food_fetch_cells: {
        Row: { app_id: string; cell_key: string; fetch_group: string; fetched_at: string };
        Insert: { app_id: string; cell_key: string; fetch_group?: string; fetched_at?: string };
        Update: Partial<{ app_id: string; cell_key: string; fetch_group: string; fetched_at: string }>;
        Relationships: [];
      };
      food_dish_budget: {
        Row: { app_id: string; month: string; calls: number };
        Insert: { app_id: string; month: string; calls?: number };
        Update: Partial<{ app_id: string; month: string; calls: number }>;
        Relationships: [];
      };
      food_fetch_budget: {
        Row: { app_id: string; day: string; calls: number };
        Insert: { app_id: string; day: string; calls?: number };
        Update: Partial<{ app_id: string; day: string; calls: number }>;
        Relationships: [];
      };
      /** A row here means the app uses Scheduling (migration 0056). */
      schedule_settings: {
        Row: {
          app_id: string;
          time_zone: string;
          default_duration_minutes: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_settings"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_settings"]["Row"]>;
        Relationships: [];
      };
      schedule_customers: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          email: string | null;
          phone: string | null;
          address: string | null;
          entry_notes: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_customers"]["Row"]> & {
          app_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_customers"]["Row"]>;
        Relationships: [];
      };
      schedule_series: {
        Row: {
          id: string;
          app_id: string;
          customer_id: string;
          starts_on: string;
          start_time: string;
          duration_minutes: number;
          interval_weeks: number;
          ends_on: string | null;
          service: string | null;
          notes: string | null;
          active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_series"]["Row"]> & {
          app_id: string;
          customer_id: string;
          starts_on: string;
          start_time: string;
          duration_minutes: number;
          interval_weeks: number;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_series"]["Row"]>;
        Relationships: [];
      };
      schedule_visits: {
        Row: {
          id: string;
          app_id: string;
          customer_id: string;
          series_id: string | null;
          starts_at: string;
          /** The local date of the occurrence a repeat-rule visit stands for; null for one-off visits. */
          occurrence_on: string | null;
          duration_minutes: number;
          status: ScheduleVisitStatus;
          service: string | null;
          notes: string | null;
          entry_instructions: string | null;
          confirmed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_visits"]["Row"]> & {
          app_id: string;
          customer_id: string;
          starts_at: string;
          duration_minutes: number;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_visits"]["Row"]>;
        Relationships: [];
      };
      /** The owner's reminder email (migration 0058). `enabled` turns the automatic sender (phase 5) on. */
      reminder_settings: {
        Row: {
          app_id: string;
          enabled: boolean;
          hours_before: number;
          subject: string;
          body: string;
          prep_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["reminder_settings"]["Row"]> & {
          app_id: string;
          subject: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["reminder_settings"]["Row"]>;
        Relationships: [];
      };
      /**
       * One automatic reminder email per visit (migration 0059). The service-role sender writes it; org editors can
       * only read their app's rows. `error` is a short code, never Gmail's response or the message text.
       */
      reminder_log: {
        Row: {
          id: string;
          app_id: string;
          visit_id: string;
          kind: "before";
          status: "sending" | "sent" | "failed" | "skipped";
          /** 'no_email' | 'bad_address' | 'send_failed' | 'rate_limited' | 'interrupted' */
          error: string | null;
          to_email: string | null;
          attempts: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["reminder_log"]["Row"]> & {
          app_id: string;
          visit_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["reminder_log"]["Row"]>;
        Relationships: [];
      };
      /** The app's connected Gmail account (migration 0057). The refresh token is encrypted; service-role routes only. */
      google_connections: {
        Row: {
          app_id: string;
          google_email: string;
          /** AES-256-GCM sealed by src/lib/integrations/google/crypto.ts. */
          refresh_token_enc: string;
          scopes: string[];
          connected_by: string | null;
          connected_at: string;
          /** "reconnect" once Google says the grant is gone. */
          last_error: string | null;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["google_connections"]["Row"]> & {
          app_id: string;
          google_email: string;
          refresh_token_enc: string;
        };
        Update: Partial<Database["public"]["Tables"]["google_connections"]["Row"]>;
        Relationships: [];
      };
      /**
       * One owner-made reminder automation (migration 0060). Service-role only: the private Automation screen and
       * the cron sender read and write it; no anon or signed-in Supabase user has a policy or a grant.
       */
      automation_reminders: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          enabled: boolean;
          /** Set when it is switched on; occurrences before it are never sent. */
          activated_at: string | null;
          schedule_kind: "weekly" | "once";
          /** 0 = Sunday; set for a weekly reminder, null for a one-off. */
          weekday: number | null;
          /** Local date ("YYYY-MM-DD"); set for a one-off, null for a weekly reminder. */
          once_date: string | null;
          /** Local wall-clock time; PostgREST returns "HH:MM:SS". */
          send_time: string;
          time_zone: string;
          subject: string;
          body: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["automation_reminders"]["Row"]> & {
          app_id: string;
          name: string;
          schedule_kind: "weekly" | "once";
          send_time: string;
          subject: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["automation_reminders"]["Row"]>;
        Relationships: [];
      };
      /** The people an automation sends to (migration 0060). Service-role only. */
      automation_recipients: {
        Row: {
          id: string;
          reminder_id: string;
          app_id: string;
          name: string | null;
          email: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["automation_recipients"]["Row"]> & {
          reminder_id: string;
          app_id: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["automation_recipients"]["Row"]>;
        Relationships: [];
      };
      /** One send attempt per reminder, occurrence and address (migration 0060). Service-role only. */
      automation_send_log: {
        Row: {
          id: string;
          app_id: string;
          reminder_id: string;
          /** The scheduled instant this send belongs to. */
          occurrence_at: string;
          email: string;
          status: "sending" | "sent" | "failed";
          /** 'rate_limited' | 'send_failed' | 'bad_address' | 'interrupted' */
          error: string | null;
          attempts: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["automation_send_log"]["Row"]> & {
          app_id: string;
          reminder_id: string;
          occurrence_at: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["automation_send_log"]["Row"]>;
        Relationships: [];
      };
      /** One-time nonces for a Google sign-in started inside a published app (migration 0060). Service-role only. */
      google_oauth_states: {
        Row: {
          nonce: string;
          app_id: string;
          email: string;
          expires_at: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["google_oauth_states"]["Row"]> & {
          nonce: string;
          app_id: string;
          email: string;
          expires_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["google_oauth_states"]["Row"]>;
        Relationships: [];
      };
      /**
       * One private request link an app owner gave a client (migration 0063). Service-role only: the public
       * `/request/[token]` page and the dashboard's Requests page read it through server code that checks the
       * token / editor permission first.
       */
      client_request_links: {
        Row: {
          id: string;
          app_id: string;
          token: string;
          client_name: string;
          client_email: string | null;
          /** The owner's address when the link was made; new-request emails go here. */
          notify_email: string;
          created_at: string;
          revoked_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["client_request_links"]["Row"]> & {
          app_id: string;
          token: string;
          client_name: string;
          notify_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_request_links"]["Row"]>;
        Relationships: [];
      };
      /**
       * One client's message and files (migration 0063). Service-role only, like its link. `uploading` rows are
       * created before the browser uploads; the submit route flips one to `new` after checking storage.
       */
      /** A suggested site change from a client's chat message (migration 0067). Service-role only. */
      client_changes: {
        Row: {
          id: string;
          app_id: string;
          request_id: string;
          status: ClientChangeStatus;
          edits: ChangeEdit[];
          preview: boolean;
          check_attempts: number;
          screenshot_path: string | null;
          applied_at: string | null;
          checked_at: string | null;
          done_reply_id: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["client_changes"]["Row"]> & {
          app_id: string;
          request_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_changes"]["Row"]>;
        Relationships: [];
      };
      /** A phone that gets client chat notifications (migration 0067). Service-role only. */
      owner_push_subscriptions: {
        Row: {
          id: string;
          app_id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["owner_push_subscriptions"]["Row"]> & {
          app_id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["owner_push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      /** Instagram flyer post jobs queued from the client chat to the owner's MacBook (migration 0069). Service-role only. */
      client_flyer_jobs: {
        Row: {
          id: string;
          app_id: string;
          request_id: string;
          file_index: number;
          status: ClientFlyerJobStatus;
          show_date: string | null;
          folder_path: string | null;
          flyer_file: string | null;
          caption_file: string | null;
          caption_source: ClientFlyerCaptionSource | null;
          caption_text: string | null;
          replaces_job_id: string | null;
          caption_choice: ClientFlyerCaptionChoice | null;
          added_names: string[] | null;
          suggested_caption: string | null;
          error: string | null;
          attempts: number;
          is_flyer: boolean | null;
          scanned_at: string | null;
          scan_attempts: number;
          scan_error: string | null;
          headliners: string[] | null;
          features: string[] | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["client_flyer_jobs"]["Row"]> & {
          app_id: string;
          request_id: string;
          file_index: number;
        };
        Update: Partial<Database["public"]["Tables"]["client_flyer_jobs"]["Row"]>;
        Relationships: [];
      };
      client_requests: {
        Row: {
          id: string;
          app_id: string;
          link_id: string;
          message: string;
          files: ClientRequestFile[];
          status: ClientRequestStatus;
          created_at: string;
          submitted_at: string | null;
          /** When the Mac Studio confirmed it saved every file (migration 0064). */
          archived_at: string | null;
          /** When the archived files were removed from Supabase storage (migration 0064). */
          files_removed_at: string | null;
          /** The Qwen note shown only in the owner's dashboard (migration 0065). */
          ai_summary: string | null;
          /** A suggested reply from Qwen; the owner may edit it before sending (migration 0065). */
          ai_draft: string | null;
          /** When Qwen wrote the note, or null while the request is still in the notes queue (migration 0065). */
          ai_noted_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["client_requests"]["Row"]> & {
          app_id: string;
          link_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_requests"]["Row"]>;
        Relationships: [];
      };
      /**
       * One owner reply in a client chat (migration 0065). Scoped to a link, so a replaced link starts a fresh
       * conversation. Service-role only, like the request it answers.
       */
      client_replies: {
        Row: {
          id: string;
          app_id: string;
          link_id: string;
          body: string;
          /** Owner attachments, same shape as `client_requests.files` (migration 0066). */
          files: ClientRequestFile[];
          status: ClientReplyStatus;
          created_at: string;
          /** When the cleanup removed the owner's files 30 days after sending (migration 0066). */
          files_removed_at: string | null;
          scheduled_for: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["client_replies"]["Row"]> & {
          app_id: string;
          link_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_replies"]["Row"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_organization: {
        Args: { p_name: string; p_slug: string };
        Returns: Database["public"]["Tables"]["organizations"]["Row"];
      };
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
  };
}
