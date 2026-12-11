<?php

require __DIR__.'/bootstrap.php';
$migration = require dirname(__DIR__).'/database/migrations/0001_01_01_000000_create_ravu_app_tables.php';
$migration->up();
$user = new App\Models\User;
$user->forceFill([
    'name' => 'Browser Test Partner', 'email' => 'browser-partner@example.test',
    'password' => 'BrowserTestPassword123', 'role' => 'merchant', 'email_verified_at' => now(),
])->save();
Illuminate\Support\Facades\DB::table('partner_categories')->insert([
    'name' => 'Browser database category', 'created_at' => now(), 'updated_at' => now(),
]);
Illuminate\Support\Facades\DB::table('operating_areas')->insert([
    'code' => 'DSM', 'name' => json_encode(['en' => 'Dar es Salaam']), 'active' => true,
]);
echo "Browser fixtures ready.\n";
