<?php

/*
 * Tanzania's regions and their districts, for the partner portal's business location fields.
 * Mainland regions and districts follow the 2022 census administrative units; Zanzibar's five
 * regions use their official Swahili names. Region and district are stored by name.
 */
return [
    'regions' => [
        'Arusha' => ['Arusha City', 'Arusha', 'Karatu', 'Longido', 'Meru', 'Monduli', 'Ngorongoro'],
        'Dar es Salaam' => ['Ilala', 'Kigamboni', 'Kinondoni', 'Temeke', 'Ubungo'],
        'Dodoma' => ['Bahi', 'Chamwino', 'Chemba', 'Dodoma City', 'Kondoa', 'Kongwa', 'Mpwapwa'],
        'Geita' => ['Bukombe', 'Chato', 'Geita', 'Mbogwe', "Nyang'hwale"],
        'Iringa' => ['Iringa Municipal', 'Iringa', 'Kilolo', 'Mufindi'],
        'Kagera' => ['Biharamulo', 'Bukoba Municipal', 'Bukoba', 'Karagwe', 'Kyerwa', 'Missenyi', 'Muleba', 'Ngara'],
        'Katavi' => ['Mlele', 'Mpanda', 'Tanganyika'],
        'Kigoma' => ['Buhigwe', 'Kakonko', 'Kasulu', 'Kibondo', 'Kigoma', 'Uvinza'],
        'Kilimanjaro' => ['Hai', 'Moshi Municipal', 'Moshi', 'Mwanga', 'Rombo', 'Same', 'Siha'],
        'Lindi' => ['Kilwa', 'Lindi', 'Liwale', 'Nachingwea', 'Ruangwa'],
        'Manyara' => ['Babati', 'Hanang', 'Kiteto', 'Mbulu', 'Simanjiro'],
        'Mara' => ['Bunda', 'Butiama', 'Musoma Municipal', 'Musoma', 'Rorya', 'Serengeti', 'Tarime'],
        'Mbeya' => ['Chunya', 'Kyela', 'Mbarali', 'Mbeya City', 'Mbeya', 'Rungwe'],
        'Morogoro' => ['Gairo', 'Kilombero', 'Kilosa', 'Malinyi', 'Morogoro Municipal', 'Morogoro', 'Mvomero', 'Ulanga'],
        'Mtwara' => ['Masasi', 'Mtwara Municipal', 'Mtwara', 'Nanyumbu', 'Newala', 'Tandahimba'],
        'Mwanza' => ['Ilemela', 'Kwimba', 'Magu', 'Misungwi', 'Nyamagana', 'Sengerema', 'Ukerewe'],
        'Njombe' => ['Ludewa', 'Makete', 'Njombe', "Wanging'ombe"],
        'Pwani' => ['Bagamoyo', 'Kibaha', 'Kibiti', 'Kisarawe', 'Mafia', 'Mkuranga', 'Rufiji'],
        'Rukwa' => ['Kalambo', 'Nkasi', 'Sumbawanga'],
        'Ruvuma' => ['Mbinga', 'Namtumbo', 'Nyasa', 'Songea', 'Tunduru'],
        'Shinyanga' => ['Kahama', 'Kishapu', 'Shinyanga Municipal', 'Shinyanga'],
        'Simiyu' => ['Bariadi', 'Busega', 'Itilima', 'Maswa', 'Meatu'],
        'Singida' => ['Ikungi', 'Iramba', 'Manyoni', 'Mkalama', 'Singida Municipal', 'Singida'],
        'Songwe' => ['Ileje', 'Mbozi', 'Momba', 'Songwe'],
        'Tabora' => ['Igunga', 'Kaliua', 'Nzega', 'Sikonge', 'Tabora Municipal', 'Urambo', 'Uyui'],
        'Tanga' => ['Handeni', 'Kilindi', 'Korogwe', 'Lushoto', 'Mkinga', 'Muheza', 'Pangani', 'Tanga City'],
        'Kaskazini Pemba' => ['Micheweni', 'Wete'],
        'Kusini Pemba' => ['Chake Chake', 'Mkoani'],
        'Kaskazini Unguja' => ['Kaskazini A', 'Kaskazini B'],
        'Kusini Unguja' => ['Kati', 'Kusini'],
        'Mjini Magharibi' => ['Magharibi A', 'Magharibi B', 'Mjini'],
    ],

    // Rough bounding box of Tanzania, to catch a GPS point typed the wrong way round.
    'bounds' => ['lat' => [-11.8, -0.9], 'lng' => [29.2, 40.6]],
];
