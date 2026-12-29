<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * TESTS ONLY. A copy of the RAVU app's tables the website uses, so the test suite runs
 * on an in-memory database. The real tables belong to the RAVU API (its migrations);
 * the website has no migrations of its own. Column names and types follow the app's
 * schema (staging/ravu-bd, Nov 2026).
 */
return new class extends Migration
{
    public function up(): void
    {
        $audit = function (Blueprint $t, bool $version = true): void {
            $t->foreignId('created_by')->nullable();
            $t->foreignId('updated_by')->nullable();
            if ($version) {
                $t->integer('version')->default(1);
            }
        };

        Schema::create('users', function (Blueprint $t) use ($audit) {
            $t->id();
            $t->string('name');
            $t->string('email')->nullable()->unique();
            $t->timestamp('email_verified_at')->nullable();
            $t->string('password');
            $t->rememberToken();
            $t->timestamps();
            $t->string('phone')->nullable()->unique();
            $t->timestamp('phone_verified_at')->nullable();
            $t->string('role')->default('rider');
            $t->string('status')->default('active');
            $t->string('locale')->default('en');
            $t->boolean('marketing_consent')->default(false);
            $t->text('mfa_secret')->nullable();
            $t->timestamp('mfa_confirmed_at')->nullable();
            $t->bigInteger('mfa_last_counter')->nullable();
            $t->integer('version')->default(1);
            $t->boolean('whatsapp_opt_in')->default(false);
            $t->timestamp('closed_at')->nullable();
            $t->string('registration_area_code')->nullable();
            $t->string('avatar_path')->nullable();
            $t->string('avatar_mime')->nullable();
            $t->json('notification_preferences')->nullable();
            $audit($t, false);
            $t->bigInteger('console_access_version')->default(1);
            $t->boolean('console_password_change_required')->default(false);
        });

        Schema::create('password_reset_tokens', function (Blueprint $t) {
            $t->string('email')->primary();
            $t->string('token');
            $t->timestamp('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $t) {
            $t->string('id')->primary();
            $t->foreignId('user_id')->nullable()->index();
            $t->string('ip_address', 45)->nullable();
            $t->text('user_agent')->nullable();
            $t->longText('payload');
            $t->integer('last_activity')->index();
        });

        Schema::create('cache', function (Blueprint $t) {
            $t->string('key')->primary();
            $t->mediumText('value');
            $t->integer('expiration');
        });
        Schema::create('cache_locks', function (Blueprint $t) {
            $t->string('key')->primary();
            $t->string('owner');
            $t->integer('expiration');
        });
        Schema::create('jobs', function (Blueprint $t) {
            $t->id();
            $t->string('queue')->index();
            $t->longText('payload');
            $t->unsignedTinyInteger('attempts');
            $t->unsignedInteger('reserved_at')->nullable();
            $t->unsignedInteger('available_at');
            $t->unsignedInteger('created_at');
        });
        Schema::create('failed_jobs', function (Blueprint $t) {
            $t->id();
            $t->string('uuid')->unique();
            $t->text('connection');
            $t->text('queue');
            $t->longText('payload');
            $t->longText('exception');
            $t->timestamp('failed_at')->useCurrent();
        });

        Schema::create('audit_entries', function (Blueprint $t) {
            $t->id();
            $t->foreignId('actor_id')->nullable();
            $t->string('action');
            $t->string('subject_type');
            $t->unsignedBigInteger('subject_id');
            $t->text('reason')->nullable();
            $t->json('changes')->nullable();
            $t->string('request_id')->nullable();
            $t->timestamps();
            $t->json('actor_role_snapshot')->nullable();
            $t->bigInteger('subject_version')->nullable();
            $t->json('old_values')->nullable();
            $t->json('new_values')->nullable();
            $t->json('evidence_ids')->nullable();
        });

        Schema::create('content_entries', function (Blueprint $t) use ($audit) {
            $t->id();
            $t->string('key')->unique();
            $t->json('title');
            $t->json('body');
            $t->string('status')->default('draft');
            $t->integer('version')->default(1);
            $t->timestamps();
            $audit($t, false);
        });

        Schema::create('system_settings', function (Blueprint $t) use ($audit) {
            $t->id();
            $t->string('key')->unique();
            $t->json('value');
            $t->integer('version')->default(1);
            $t->timestamps();
            $audit($t, false);
        });

        Schema::create('user_notifications', function (Blueprint $t) use ($audit) {
            $t->id();
            $t->foreignId('user_id');
            $t->string('type');
            $t->json('title');
            $t->json('body');
            $t->json('data')->nullable();
            $t->timestamp('read_at')->nullable();
            $t->timestamps();
            $t->string('deduplication_key')->nullable();
            $audit($t);
            $t->unique(['user_id', 'deduplication_key']);
        });

        Schema::create('membership_plans', function (Blueprint $t) use ($audit) {
            $t->id();
            $t->string('code')->unique();
            $t->string('name');
            $t->bigInteger('annual_amount');
            $t->string('currency')->default('TZS');
            $t->json('benefits')->nullable();
            $t->boolean('active')->default(true);
            $t->timestamps();
            $audit($t);
            $t->integer('grace_days')->nullable();
            $t->string('benefits_status')->default('not_approved');
            $t->string('grace_status')->default('not_approved');
            $t->bigInteger('annual_amount_minor')->nullable();
        });

        Schema::create('payments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id');
            $t->foreignId('membership_plan_id');
            $t->string('reference', 40);
            $t->string('provider')->default('azampesa');
            $t->string('status');
            $t->unsignedBigInteger('amount');
            $t->timestamp('settled_at')->nullable();
            $t->timestamp('membership_starts_at')->nullable();
            $t->timestamp('membership_ends_at')->nullable();
            $t->boolean('simulated')->default(false);
            $t->timestamps();
        });

        Schema::create('memberships', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id');
            $t->foreignId('membership_plan_id');
            $t->foreignId('payment_id');
            $t->timestamp('starts_at');
            $t->timestamp('ends_at');
            $t->string('status')->default('active');
            $t->timestamps();
        });

        Schema::create('driver_profiles', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id');
            $t->string('vehicle_type')->nullable();
            $t->string('vehicle_plate', 30)->nullable();
            $t->timestamps();
        });

        Schema::create('member_passes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id');
            $t->foreignId('partner_offer_id');
            $t->string('code', 40)->unique();
            $t->timestamp('expires_at');
            $t->timestamp('used_at')->nullable();
            $t->timestamps();
        });

        // Marketplace partners, their offers, governed proposals, website offer requests and redemptions
        // (RAVU API 2026_10_30_000004, 2026_12_07_000001 and 2026_12_13_000001, the columns the website uses).
        Schema::create('partners', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('category')->nullable();
            $t->string('address')->nullable();
            $t->string('phone')->nullable();
            $t->boolean('verified')->default(false);
            $t->boolean('consent_confirmed')->default(false);
            $t->string('status')->default('draft');
            $t->integer('version')->default(1);
            $t->foreignId('shop_id')->nullable()->unique();
            $t->string('tin', 9)->nullable();
            $t->string('business_licence_number', 50)->nullable();
            $t->timestamps();
        });
        Schema::create('partner_locations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_id');
            $t->string('tin', 9)->nullable();
            $t->string('business_licence_number', 50)->nullable();
        });
        Schema::create('partner_offers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_id');
            $t->foreignId('created_by')->nullable();
            $t->foreignId('updated_by')->nullable();
            $t->json('title');
            $t->json('terms');
            $t->string('audience')->default('both');
            $t->json('eligible_plans')->nullable();
            $t->timestamp('starts_at');
            $t->timestamp('ends_at');
            $t->unsignedInteger('redemption_limit')->nullable();
            $t->string('status')->default('draft');
            $t->unsignedSmallInteger('discount_percent')->nullable();
            $t->string('discount_code', 24)->nullable()->unique();
            $t->json('vehicle_types')->nullable();
            self::discountTargeting($t);
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });
        Schema::create('offer_drafts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_id');
            $t->json('payload');
            $t->string('status', 16)->default('draft');
            $t->foreignId('published_offer_id')->nullable()->unique();
            $t->timestamps();
        });
        Schema::create('offer_requests', function (Blueprint $t) {
            $t->id();
            $t->foreignId('shop_id');
            $t->foreignId('requested_by');
            $t->foreignId('partner_id')->nullable();
            $t->foreignId('draft_id')->nullable()->unique();
            $t->json('title');
            $t->json('terms');
            $t->string('audience', 10);
            $t->json('eligible_plans')->nullable();
            $t->unsignedSmallInteger('discount_percent')->nullable();
            $t->string('discount_code', 24)->unique();
            $t->json('vehicle_types')->nullable();
            self::discountTargeting($t);
            $t->timestamp('starts_at');
            $t->timestamp('ends_at');
            $t->unsignedInteger('redemption_limit')->nullable();
            $t->string('status', 16)->default('submitted');
            $t->foreignId('decided_by')->nullable();
            $t->timestamp('decided_at')->nullable();
            $t->text('decline_reason')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });
        Schema::create('redemptions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id');
            $t->foreignId('member_pass_id')->unique();
            $t->unsignedBigInteger('quoted_amount')->nullable();
            $t->unsignedBigInteger('paid_amount')->nullable();
            $t->unsignedBigInteger('saving_amount')->default(0);
            $t->bigInteger('quoted_amount_minor')->nullable();
            $t->bigInteger('paid_amount_minor')->nullable();
            $t->bigInteger('saving_amount_minor')->nullable();
            $t->string('currency', 3)->default('TZS');
            $t->string('status')->default('pending');
            // API 2026_12_27_000001: the branch where the benefit was used, when the member said.
            $t->foreignId('shop_location_id')->nullable();
            $t->timestamps();
        });

        // A merchant's business (the API's "shop") and its locations: partner business registration.
        Schema::create('shops', function (Blueprint $t) {
            $t->id();
            $t->foreignId('owner_id');
            $t->string('name', 160);
            $t->string('business_category', 60);
            $t->text('description')->nullable();
            $t->string('phone', 16);
            $t->string('address');
            $t->string('area_code', 50);
            $t->decimal('latitude', 10, 7)->nullable();
            $t->decimal('longitude', 10, 7)->nullable();
            $t->boolean('consent_confirmed')->default(false);
            $t->string('status', 20)->default('pending');
            $t->text('review_reason')->nullable();
            $t->text('verification_evidence')->nullable();
            $t->foreignId('reviewed_by')->nullable();
            $t->timestamp('reviewed_at')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
            $t->foreignId('created_by')->nullable();
            $t->foreignId('updated_by')->nullable();
            $t->string('tin', 9)->nullable();
            $t->string('business_licence_number', 50)->nullable();
            $t->date('business_licence_expires_on')->nullable();
            $t->string('business_licence_document_path')->nullable();
            $t->string('business_licence_document_mime', 100)->nullable();
            $t->unsignedInteger('business_licence_document_size')->nullable();
            $t->string('business_licence_document_sha256', 64)->nullable();
            $t->timestamp('business_licence_document_uploaded_at')->nullable();
        });

        Schema::create('shop_locations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('shop_id');
            $t->string('label', 120);
            $t->string('address');
            $t->string('area_code', 50)->nullable();
            $t->string('phone', 16)->nullable();
            $t->decimal('latitude', 10, 7)->nullable();
            $t->decimal('longitude', 10, 7)->nullable();
            $t->boolean('is_primary')->default(false);
            $t->boolean('uses_business_tin')->default(true);
            $t->string('tin', 9)->nullable();
            $t->boolean('uses_business_licence')->default(true);
            $t->string('business_licence_number', 50)->nullable();
            $t->date('business_licence_expires_on')->nullable();
            $t->timestamps();
        });

        Schema::create('operating_areas', function (Blueprint $t) {
            $t->id();
            $t->string('code', 50)->unique();
            $t->json('name');
            $t->boolean('active')->default(false);
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });

        Schema::create('partner_categories', function (Blueprint $t) {
            $t->id();
            $t->string('name', 60)->unique();
            $t->string('name_sw', 60)->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });
        // A partner business's products and services (RAVU API 2026_12_16_000001).
        Schema::create('shop_offerings', function (Blueprint $t) {
            $t->id();
            $t->foreignId('shop_id');
            $t->string('kind', 10);
            $t->string('name', 160);
            $t->string('category', 60);
            $t->text('description')->nullable();
            $t->string('pricing_model', 16)->default('fixed');
            $t->unsignedBigInteger('price_tzs')->nullable();
            $t->unsignedBigInteger('price_max_tzs')->nullable();
            $t->string('availability', 12)->default('available');
            $t->string('image_path')->nullable();
            $t->string('image_mime', 100)->nullable();
            $t->unsignedInteger('image_size')->nullable();
            $t->string('image_sha256', 64)->nullable();
            $t->string('status', 10)->default('active');
            $t->string('review_status', 10)->default('pending');
            $t->text('review_reason')->nullable();
            $t->foreignId('reviewed_by')->nullable();
            $t->timestamp('reviewed_at')->nullable();
            $t->foreignId('created_by')->nullable();
            $t->foreignId('updated_by')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });

        // Partner workspace (RAVU API 2026_12_26_000001-4), the columns the website uses.
        Schema::table('shop_offerings', function (Blueprint $t) {
            $t->string('sku', 80)->nullable();
            $t->unsignedInteger('stock_quantity')->nullable();
            $t->unsignedSmallInteger('duration_minutes')->nullable();
            $t->boolean('appointment_required')->default(false);
        });
        Schema::create('shop_offering_locations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('shop_offering_id');
            $t->foreignId('shop_location_id');
            $t->boolean('available')->default(true);
            $t->unsignedInteger('stock_quantity')->nullable();
            $t->unsignedSmallInteger('capacity')->nullable();
            $t->timestamps();
            $t->unique(['shop_offering_id', 'shop_location_id']);
        });
        Schema::create('partner_transactions', function (Blueprint $t) {
            $t->id();
            $t->string('reference', 24)->unique();
            $t->foreignId('shop_id');
            $t->foreignId('shop_location_id')->nullable();
            $t->foreignId('member_id')->nullable();
            $t->string('type', 20);
            $t->string('status', 30);
            $t->string('source', 12)->default('partner');
            $t->string('currency', 3)->default('TZS');
            $t->bigInteger('gross_minor')->default(0);
            $t->bigInteger('discount_minor')->default(0);
            $t->bigInteger('total_minor')->default(0);
            $t->string('payment_status', 16)->default('unpaid');
            $t->string('idempotency_key', 64)->nullable();
            $t->foreignId('created_by')->nullable();
            $t->foreignId('updated_by')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
            $t->unique(['shop_id', 'idempotency_key']);
        });
        Schema::create('product_orders', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id')->unique();
            $t->string('fulfilment', 12)->default('collection');
            $t->text('delivery_address')->nullable();
            $t->text('notes')->nullable();
            // API 2026_12_31_000001: the client's code that confirms a delivery.
            $t->string('delivery_code', 4)->nullable();
            $t->timestampTz('delivery_code_sent_at')->nullable();
            $t->unsignedSmallInteger('delivery_code_issues')->default(0);
            $t->unsignedSmallInteger('delivery_code_attempts')->default(0);
            $t->timestampTz('delivery_confirmed_at')->nullable();
            $t->unsignedBigInteger('delivery_confirmed_by')->nullable();
            // API 2026_12_31_000002 and 000003: the client's map pin and the delivery fee they agreed.
            $t->decimal('delivery_latitude', 10, 7)->nullable();
            $t->decimal('delivery_longitude', 10, 7)->nullable();
            $t->unsignedBigInteger('delivery_fee_minor')->nullable();
            $t->unsignedBigInteger('delivery_tariff_id')->nullable();
            $t->string('delivery_vehicle_type', 20)->nullable();
            $t->unsignedInteger('delivery_distance_meters')->nullable();
            $t->unsignedInteger('delivery_duration_seconds')->nullable();
            $t->timestamps();
        });
        // API 2026_12_31_000004: orders carried by RAVU drivers.
        Schema::create('delivery_trips', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id');
            $t->foreignId('shop_id');
            $t->foreignId('shop_location_id');
            $t->foreignId('member_id');
            $t->foreignId('driver_id')->nullable();
            $t->string('status', 12)->default('searching');
            $t->string('area_code', 50);
            $t->string('vehicle_type', 20);
            $t->bigInteger('fee_minor');
            // What the client still owes for the goods; 0 when the order is already paid.
            $t->bigInteger('goods_minor');
            $t->text('pickup_address');
            $t->decimal('pickup_latitude', 10, 7);
            $t->decimal('pickup_longitude', 10, 7);
            $t->text('dropoff_address');
            $t->decimal('dropoff_latitude', 10, 7);
            $t->decimal('dropoff_longitude', 10, 7);
            $t->unsignedInteger('distance_meters');
            $t->unsignedInteger('duration_seconds');
            $t->string('pickup_code', 4)->nullable();
            $t->unsignedSmallInteger('pickup_attempts')->default(0);
            $t->string('return_code', 4)->nullable();
            $t->unsignedSmallInteger('return_attempts')->default(0);
            $t->foreignId('requested_by')->nullable();
            $t->timestampTz('searching_since');
            $t->timestampTz('accepted_at')->nullable();
            $t->timestampTz('picked_up_at')->nullable();
            $t->timestampTz('arrived_at_client_at')->nullable();
            $t->timestampTz('cash_confirmed_at')->nullable();
            $t->string('return_reason', 20)->nullable();
            $t->text('return_note')->nullable();
            $t->timestampTz('closed_at')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestampsTz();
            $t->index(['status', 'searching_since']);
            $t->index(['driver_id', 'id']);
            $t->index(['shop_id', 'id']);
            $t->index(['partner_transaction_id', 'id']);
        });
        Schema::create('delivery_offers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('delivery_trip_id');
            $t->foreignId('driver_id');
            $t->string('status', 10)->default('pending');
            $t->unsignedInteger('pickup_distance_meters');
            $t->timestampTz('expires_at');
            $t->timestampTz('responded_at')->nullable();
            $t->timestampsTz();
            $t->index(['delivery_trip_id', 'driver_id']);
            $t->index(['driver_id', 'status', 'expires_at']);
            $t->index(['status', 'expires_at']);
        });
        Schema::create('driver_cash_debts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('delivery_trip_id');
            $t->foreignId('driver_id');
            $t->foreignId('shop_id');
            $t->string('kind', 12);
            $t->bigInteger('amount_minor');
            $t->string('status', 10)->default('open');
            $t->timestampTz('due_at');
            // When the side that owes says it paid; the debt closes only when the other side confirms.
            $t->timestampTz('reported_at')->nullable();
            $t->timestampTz('settled_at')->nullable();
            $t->foreignId('settled_by')->nullable();
            $t->text('note')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestampsTz();
            $t->unique(['delivery_trip_id', 'kind']);
            $t->index(['driver_id', 'status']);
            $t->index(['shop_id', 'status']);
        });
        Schema::create('delivery_trip_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('delivery_trip_id');
            $t->string('event', 40);
            $t->string('from_status', 12)->nullable();
            $t->string('to_status', 12)->nullable();
            $t->foreignId('actor_id')->nullable();
            $t->json('data')->nullable();
            $t->timestampTz('created_at')->useCurrent();
            $t->index(['delivery_trip_id', 'id']);
        });
        DB::statement("CREATE UNIQUE INDEX delivery_trips_one_live_per_order ON delivery_trips (partner_transaction_id) WHERE status IN ('searching','accepted','at_shop','out','at_client','returning')");
        foreach (['insert', 'update'] as $event) {
            DB::unprepared("CREATE TRIGGER delivery_trips_valid_$event BEFORE $event ON delivery_trips WHEN NOT (
                ((NEW.status IN ('searching','cancelled','expired')) = (NEW.driver_id IS NULL))
                AND ((NEW.status IN ('out','at_client','returning','delivered','returned')) = (NEW.picked_up_at IS NOT NULL))
                AND ((NEW.status IN ('returning','returned')) = (NEW.return_reason IS NOT NULL))
                AND ((NEW.status IN ('delivered','returned','cancelled','expired')) = (NEW.closed_at IS NOT NULL))
                AND NEW.fee_minor > 0 AND NEW.goods_minor >= 0) BEGIN SELECT RAISE(ABORT, 'Invalid delivery_trips row'); END");
        }
        Schema::create('order_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id');
            $t->foreignId('shop_offering_id')->nullable();
            $t->string('name', 160);
            $t->string('sku', 80)->nullable();
            $t->bigInteger('unit_price_minor');
            $t->unsignedInteger('quantity');
            $t->bigInteger('discount_minor')->default(0);
            $t->bigInteger('line_total_minor');
            $t->timestamps();
        });
        // API 2026_12_27_000001: stock held for an order, given back once if it is rejected or cancelled.
        Schema::create('stock_reservations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id');
            $t->foreignId('shop_offering_id');
            $t->foreignId('shop_offering_location_id')->nullable();
            $t->unsignedInteger('quantity');
            $t->timestampTz('released_at')->nullable();
            $t->timestampsTz();
        });
        Schema::create('service_bookings', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id')->unique();
            $t->foreignId('shop_offering_id')->nullable();
            $t->string('offering_name', 160);
            $t->string('pricing_model', 16);
            $t->timestamp('preferred_at')->nullable();
            $t->timestamp('scheduled_at')->nullable();
            $t->unsignedSmallInteger('duration_minutes')->nullable();
            $t->text('member_notes')->nullable();
            $t->timestamps();
        });
        Schema::create('booking_quotations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id');
            $t->bigInteger('amount_minor');
            $t->text('notes')->nullable();
            $t->string('status', 12)->default('submitted');
            $t->foreignId('submitted_by')->nullable();
            $t->timestamp('decided_at')->nullable();
            $t->timestamps();
        });
        Schema::create('payment_records', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id');
            $t->string('method', 16);
            $t->bigInteger('amount_minor');
            $t->string('status', 10)->default('recorded');
            $t->string('reference', 80)->nullable();
            $t->string('collected_by', 10)->default('partner');
            $t->timestamp('received_at');
            $t->foreignId('recorded_by')->nullable();
            $t->text('void_reason')->nullable();
            $t->timestamp('voided_at')->nullable();
            $t->timestamps();
        });
        Schema::create('partner_transaction_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_transaction_id');
            $t->string('event', 40);
            $t->string('from_status', 30)->nullable();
            $t->string('to_status', 30)->nullable();
            $t->foreignId('actor_id')->nullable();
            $t->text('note')->nullable();
            $t->json('data')->nullable();
            $t->timestamp('created_at')->useCurrent();
        });
        Schema::create('return_requests', function (Blueprint $t) {
            $t->id();
            $t->string('reference', 24)->unique();
            $t->foreignId('shop_id');
            $t->foreignId('partner_transaction_id');
            $t->foreignId('member_id')->nullable();
            $t->string('kind', 24);
            $t->text('reason');
            $t->json('evidence')->nullable();
            $t->bigInteger('requested_minor');
            $t->string('status', 16)->default('submitted');
            $t->text('decision_note')->nullable();
            $t->foreignId('decided_by')->nullable();
            $t->timestamp('decided_at')->nullable();
            $t->string('refund_status', 10)->default('not_due');
            $t->bigInteger('refund_minor')->nullable();
            $t->string('refund_method', 16)->nullable();
            $t->string('refund_reference', 80)->nullable();
            $t->timestamp('refunded_at')->nullable();
            $t->foreignId('refund_recorded_by')->nullable();
            $t->foreignId('open_transaction_id')->nullable()->unique();
            $t->foreignId('created_by')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });
        Schema::create('return_request_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('return_request_id');
            $t->foreignId('order_item_id');
            $t->unsignedInteger('quantity');
            $t->timestamps();
        });
        Schema::create('return_request_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('return_request_id');
            $t->string('event', 40);
            $t->string('from_status', 16)->nullable();
            $t->string('to_status', 16)->nullable();
            $t->foreignId('actor_id')->nullable();
            $t->text('note')->nullable();
            $t->json('data')->nullable();
            $t->timestamp('created_at')->useCurrent();
        });
        Schema::create('partner_reviews', function (Blueprint $t) {
            $t->id();
            $t->foreignId('shop_id');
            $t->foreignId('member_id');
            $t->foreignId('partner_transaction_id')->nullable()->unique();
            $t->foreignId('shop_offering_id')->nullable();
            $t->foreignId('shop_location_id')->nullable();
            $t->unsignedSmallInteger('rating');
            $t->text('body')->nullable();
            $t->string('moderation_status', 12)->default('published');
            $t->text('partner_response')->nullable();
            $t->foreignId('responded_by')->nullable();
            $t->timestamp('responded_at')->nullable();
            $t->text('report_reason')->nullable();
            $t->foreignId('reported_by')->nullable();
            $t->timestamp('reported_at')->nullable();
            $t->timestamps();
        });
        Schema::create('partner_team_members', function (Blueprint $t) {
            $t->id();
            $t->foreignId('shop_id');
            $t->foreignId('user_id');
            $t->string('role', 24);
            $t->json('permissions');
            $t->string('status', 10)->default('active');
            $t->foreignId('invited_by')->nullable();
            $t->foreignId('updated_by')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
            $t->unique(['shop_id', 'user_id']);
        });
        Schema::create('partner_team_member_locations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('partner_team_member_id');
            $t->foreignId('shop_location_id');
            $t->timestamps();
            $t->unique(['partner_team_member_id', 'shop_location_id']);
        });
        Schema::create('partner_payment_methods', function (Blueprint $t) {
            $t->id();
            $t->foreignId('shop_id');
            $t->foreignId('shop_location_id')->nullable();
            $t->string('method', 16);
            $t->string('label', 80);
            $t->text('instructions')->nullable();
            $t->string('account_reference', 80)->nullable();
            $t->boolean('active')->default(true);
            $t->foreignId('updated_by')->nullable();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });
    }

    /** Discount targeting on offer requests and partner offers (RAVU API 2026_12_16_000002). */
    private static function discountTargeting(Blueprint $t): void
    {
        $t->string('discount_type', 10)->default('percent');
        $t->unsignedBigInteger('discount_amount_tzs')->nullable();
        $t->string('target_type', 10)->default('business');
        $t->json('target_offering_ids')->nullable();
        $t->string('target_category', 60)->nullable();
        $t->json('excluded_offering_ids')->nullable();
        $t->json('location_ids')->nullable();
        $t->unsignedBigInteger('min_purchase_tzs')->nullable();
        $t->unsignedBigInteger('max_discount_tzs')->nullable();
    }
};
