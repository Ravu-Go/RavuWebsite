<?php

return [
    'terms_url' => env('PARTNER_TERMS_URL'),
    'privacy_url' => env('PARTNER_PRIVACY_URL'),
    'terms_version' => env('PARTNER_TERMS_VERSION', 'v1'),
    'privacy_version' => env('PARTNER_PRIVACY_VERSION', 'v1'),

    /*
    | Business categories a partner can pick. Saved as text in the app's partners.category,
    | so a partner can also type its own. Edit this list to change the suggestions.
    */
    'categories' => [
        'Fuel Stations',
        'Motorcycle Workshops',
        'Vehicle Workshops',
        'Spare Parts Dealers',
        'Insurance Providers',
        'Financial Institutions',
        'Vehicle Dealerships',
        'Retail Businesses',
        'Healthcare Providers',
        'Other Services',
    ],

    /*
    | Documents every partner uploads before RAVU reviews the application.
    */
    'document_requirements' => [
        [
            'document_type' => 'tin_certificate',
            'label' => 'TIN certificate',
            'description' => 'Tax identification document for the business.',
            'is_required' => true,
            'requires_expiry_date' => false,
        ],
        [
            'document_type' => 'business_registration_certificate',
            'label' => 'Business registration certificate',
            'description' => 'Certificate or record showing the business registration.',
            'is_required' => true,
            'requires_expiry_date' => false,
        ],
        [
            'document_type' => 'business_license',
            'label' => 'Valid business license',
            'description' => 'Current operating license, where applicable.',
            'is_required' => true,
            'requires_expiry_date' => true,
        ],
    ],

    // A cashier can void a visit recorded by mistake within this many hours.
    'void_window_hours' => (int) env('PARTNER_VOID_WINDOW_HOURS', 24),
];
