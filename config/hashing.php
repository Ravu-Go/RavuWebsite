<?php

/*
|--------------------------------------------------------------------------
| Password hashing
|--------------------------------------------------------------------------
|
| Sign-in checks passwords against the RAVU app's users table. The app writes bcrypt
| hashes with the $2a$/$2b$ prefix, which PHP verifies but does not label "bcrypt", so
| Laravel's algorithm check ("verify") would reject them with a server error. Turning
| that check off lets password_verify() handle them; new hashes are still $2y$ bcrypt.
|
*/

return [
    'driver' => env('HASH_DRIVER', 'bcrypt'),

    'bcrypt' => [
        'rounds' => env('BCRYPT_ROUNDS', 12),
        'verify' => env('HASH_VERIFY', false),
        'limit' => env('BCRYPT_LIMIT', null),
    ],

    'argon' => [
        'memory' => env('ARGON_MEMORY', 65536),
        'threads' => env('ARGON_THREADS', 1),
        'time' => env('ARGON_TIME', 4),
        'verify' => env('HASH_VERIFY', false),
    ],

    // Never rewrite a password hash on sign-in: the RAVU app reads the same column.
    'rehash_on_login' => false,
];
