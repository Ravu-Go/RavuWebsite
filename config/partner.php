<?php

return [
    // Links shown on partner sign-up and sent to the mobile app.
    'terms_url' => env('PARTNER_TERMS_URL'),
    'privacy_url' => env('PARTNER_PRIVACY_URL'),

    /*
    | Business registration documents partners upload in the portal. They are private:
    | only the partner and super admins can open them. Use an S3-compatible disk when the
    | server's filesystem is not kept between deploys.
    */
    'documents_disk' => env('PARTNER_DOCUMENTS_DISK', 'local'),
    // Largest document a partner can upload, in KB (the RAVU API allows 5 MB). PHP's
    // upload_max_filesize and post_max_size, and the web server's body limit (nginx
    // client_max_body_size), must allow at least this much.
    'documents_max_kb' => (int) env('PARTNER_DOCUMENTS_MAX_KB', 5120),

    // The RAVU API requires the licence; the others are asked for by RAVU's partner review.
    'documents' => [
        'business_licence' => ['label' => 'Business licence', 'hint' => 'The current licence for the business (the number and expiry date you entered).', 'required' => true],
        'tin_certificate' => ['label' => 'TIN certificate', 'hint' => 'The TRA certificate showing your 9-digit TIN.', 'required' => true],
        'brela_registration' => ['label' => 'BRELA registration', 'hint' => 'Certificate of incorporation or business name registration.', 'required' => true],
        'owner_id' => ['label' => "Owner's ID", 'hint' => 'NIDA ID or passport of the owner or a director.', 'required' => true],
    ],

    // Suggested when the RAVU app has no partner categories set up yet.
    'default_categories' => ['Insurance', 'Spare parts', 'Garage and repairs', 'Tyres and batteries', 'Fuel station', 'Lender'],
];
