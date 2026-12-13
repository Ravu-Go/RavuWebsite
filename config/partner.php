<?php

return [
    // Links shown on partner sign-up and sent to the mobile app.
    'terms_url' => env('PARTNER_TERMS_URL'),
    'privacy_url' => env('PARTNER_PRIVACY_URL'),

    // Sign a partner out after this many minutes with no request. 0 disables it.
    // Super Admin sessions are not affected.
    'idle_minutes' => (int) env('PARTNER_IDLE_TIMEOUT', 10),

    /*
    | Business registration documents partners upload in the portal. They are private:
    | only the partner and super admins can open them. Use an S3-compatible disk when the
    | server's filesystem is not kept between deploys.
    */
    'documents_disk' => env('PARTNER_DOCUMENTS_DISK', is_file(base_path('bootstrap/cache/partner-documents-volume')) ? 'partner_documents' : 'local'),
    // Largest document a partner can upload, in KB (the RAVU API allows 5 MB). PHP's
    // upload_max_filesize and post_max_size, and the web server's body limit (nginx
    // client_max_body_size), must allow at least this much.
    'documents_max_kb' => (int) env('PARTNER_DOCUMENTS_MAX_KB', 5120),

    // The RAVU API requires the licence; the others are asked for by RAVU's partner review.
    'documents' => [
        'business_licence' => ['label' => 'Business licence', 'hint' => 'The current licence for the business. We read its number and expiry date from it automatically.', 'required' => true],
        'tin_certificate' => ['label' => 'TIN certificate', 'hint' => 'The TRA certificate showing your 9-digit TIN.', 'required' => true],
        'brela_registration' => ['label' => 'BRELA registration', 'hint' => 'Certificate of incorporation or business name registration.', 'required' => false],
        'owner_id' => ['label' => "Owner's ID", 'hint' => 'NIDA ID or passport of the owner or a director.', 'required' => false],
    ],

    /*
    | Automatic business licence check. Each uploaded licence (the business's and each
    | branch's own) is read with Tesseract OCR on this server, matched against the two
    | Tanzanian licence layouts, and checked against the business's TIN, status and the
    | licence dates. Nothing leaves the server.
    */
    'licence_verification' => [
        'enabled' => (bool) env('PARTNER_LICENCE_VERIFICATION', true),
        'tesseract' => env('TESSERACT_PATH', 'tesseract'),
        'pdftoppm' => env('PDFTOPPM_PATH', 'pdftoppm'),
        // Seconds one OCR run may take before the check is left for the next try.
        'timeout' => (int) env('PARTNER_LICENCE_OCR_TIMEOUT', 60),
        // Failed checks allowed; one more puts the account on hold for a person to review.
        'max_failed_attempts' => 5,
        // Licence dates are Tanzanian dates: "today" and the 08:00 reminder run use this zone.
        'timezone' => 'Africa/Dar_es_Salaam',
        'reminder_days' => [30, 14, 7],
        // A licence runs one year; more than this many days either way is flagged for review.
        'term_tolerance_days' => 31,
    ],

    // Business types (the RAVU app's partner sections), used until the app's business_types table exists.
    'business_types' => ['Maintenance & repairs', 'Spare parts', 'Insurance', 'Legal assistance', 'Health & welfare', 'Training & business'],

    // Suggested when the RAVU app has no partner categories set up yet.
    'default_categories' => [
        'Automotive', 'Food & Restaurants', 'Retail', 'Healthcare', 'Hospitality', 'Education',
        'Financial Services', 'Transportation', 'Beauty & Personal Care', 'Professional Services', 'Other',
    ],
];
