<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Business licence checks (see config/partner.php, licence_verification). The server's cron
// must run `php artisan schedule:run` every minute for these to happen. Both are safe to run
// twice (reminders are recorded before they are sent), so they need no cache locks.
Schedule::command('partner:licence-reminders')->dailyAt('08:00')->timezone(config('partner.licence_verification.timezone'));
Schedule::command('partner:verify-licences')->everyTenMinutes();
// Three days and one day before the seven-day supporting-document deadline.
Schedule::command('partner:document-reminders')->hourly();
