<!DOCTYPE html>
<html lang="{{ app(\App\Services\SiteContentService::class)->locale(request()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title inertia>RAVU</title>
    <meta
        inertia
        name="description"
        content="RAVU is a membership-based mobility ecosystem connecting people, businesses, services and technology to make mobility work better."
    >
    <meta name="theme-color" content="#020617">

    <link rel="icon" type="image/png" href="/favicon.png">

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
</head>
<body class="antialiased">
    @inertia
</body>
</html>
