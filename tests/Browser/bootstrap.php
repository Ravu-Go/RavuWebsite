<?php

// This entry point is used only by the local browser test server, never by public/index.php.
$run = getenv('RAVU_BROWSER_TEST_DIR');
if (! $run || ! is_file($run.'/database.sqlite') || getenv('DB_CONNECTION') !== 'sqlite'
    || getenv('DB_DATABASE') !== $run.'/database.sqlite') {
    throw new RuntimeException('Browser tests require their own temporary SQLite database.');
}
require dirname(__DIR__, 2).'/vendor/autoload.php';
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->useStoragePath($run.'/storage');
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
config([
    'filesystems.disks.local.root' => $run.'/uploads',
    'session.files' => $run.'/storage/framework/sessions',
    'view.compiled' => $run.'/storage/framework/views',
]);

return $app;
