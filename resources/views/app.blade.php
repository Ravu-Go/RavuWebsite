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

    <link rel="preconnect" href="https://fonts.bunny.net">
    <link
        href="https://fonts.bunny.net/css?family=inter:400,500,600,700,800,900&display=swap"
        rel="stylesheet"
    >

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
</head>
<body class="antialiased">
    @inertia
</body>
</html>
