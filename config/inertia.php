<?php

/*
| Only the settings this app changes from the package defaults; Laravel merges the rest
| in from vendor/inertiajs/inertia-laravel/config/inertia.php.
*/

return [

    // Page components live in resources/js/Pages (capital P). The package default is
    // js/pages, which only matched on case-insensitive disks (Windows, macOS), so
    // assertInertia() failed on Linux and in WSL.
    'pages' => [
        'ensure_pages_exist' => false,
        'paths' => [
            resource_path('js/Pages'),
        ],
        'extensions' => ['js', 'jsx', 'svelte', 'ts', 'tsx', 'vue'],
    ],

];
