<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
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
    }
};
