<?php

/*
|--------------------------------------------------------------------------
| The RAVU app's database
|--------------------------------------------------------------------------
|
| The website has no tables of its own. It runs on the RAVU app's database (DB_*):
| sign-in uses the app's users table, and the website's content, activity log,
| mobile settings and notifications are stored in the app's content_entries,
| audit_entries, system_settings and user_notifications tables.
|
*/

return [
    // users.role of partner accounts. "merchant" is the RAVU app's business-owner account;
    // partner sign-up creates merchant accounts and merchants open the partner portal.
    'partner_role' => env('RAVU_APP_PARTNER_ROLE', 'merchant'),

    // App roles that open the website's Super Admin dashboard.
    'super_admin_roles' => array_filter(array_map('trim', explode(',', (string) env('RAVU_APP_SUPER_ADMIN_ROLES', 'administrator')))),
];
