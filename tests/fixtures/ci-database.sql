SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE `destination_categories` (
  `id` smallint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `icon` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` smallint NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_name` (`name`),
  UNIQUE KEY `uq_categories_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `destinations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `category_id` smallint unsigned NOT NULL,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `province` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `district` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `short_description` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `highlights` json NOT NULL,
  `best_time_to_visit` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `recommended_duration_days` tinyint unsigned NOT NULL DEFAULT '1',
  `avg_daily_cost_lkr` decimal(10,2) NOT NULL,
  `latitude` decimal(9,6) NOT NULL,
  `longitude` decimal(9,6) NOT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `image_attribution` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `wiki_title` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rating` decimal(2,1) NOT NULL DEFAULT '4.5',
  `is_featured` tinyint(1) NOT NULL DEFAULT '0',
  `popularity_score` int unsigned NOT NULL DEFAULT '0',
  `travel_tips` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_destinations_slug` (`slug`),
  KEY `idx_destinations_category` (`category_id`),
  KEY `idx_destinations_featured` (`is_featured`,`popularity_score`),
  KEY `idx_destinations_popularity` (`popularity_score`),
  KEY `idx_destinations_name` (`name`),
  KEY `idx_destinations_province` (`province`),
  CONSTRAINT `fk_destinations_category` FOREIGN KEY (`category_id`) REFERENCES `destination_categories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_destinations_cost` CHECK ((`avg_daily_cost_lkr` >= 0)),
  CONSTRAINT `chk_destinations_lat` CHECK ((`latitude` between -(90) and 90)),
  CONSTRAINT `chk_destinations_lng` CHECK ((`longitude` between -(180) and 180)),
  CONSTRAINT `chk_destinations_rating` CHECK ((`rating` between 0 and 5))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `expenses` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `trip_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` enum('accommodation','food','transport','activities','other') COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `expense_date` date NOT NULL,
  `notes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `version` int unsigned NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_expenses_trip` (`trip_id`,`deleted_at`,`expense_date`),
  KEY `idx_expenses_category` (`trip_id`,`category`),
  KEY `idx_expenses_updated` (`updated_at`),
  CONSTRAINT `fk_expenses_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_expenses_amount` CHECK ((`amount` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `itineraries` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `trip_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `summary` text COLLATE utf8mb4_unicode_ci,
  `source` enum('ai','manual','template') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual',
  `ai_model` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `disclaimer` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `generation_params` json DEFAULT NULL,
  `version` int unsigned NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_itineraries_trip` (`trip_id`,`deleted_at`),
  KEY `idx_itineraries_updated` (`updated_at`),
  CONSTRAINT `fk_itineraries_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `itinerary_activities` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `itinerary_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `day_number` smallint unsigned NOT NULL,
  `position` smallint unsigned NOT NULL DEFAULT '0',
  `title` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `start_time` time DEFAULT NULL,
  `end_time` time DEFAULT NULL,
  `location_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `destination_id` int unsigned DEFAULT NULL,
  `estimated_cost` decimal(12,2) NOT NULL DEFAULT '0.00',
  `activity_type` enum('sightseeing','food','transport','accommodation','activity','rest','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'activity',
  `is_completed` tinyint(1) NOT NULL DEFAULT '0',
  `version` int unsigned NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_activities_order` (`itinerary_id`,`deleted_at`,`day_number`,`position`),
  KEY `idx_activities_destination` (`destination_id`),
  KEY `idx_activities_updated` (`updated_at`),
  CONSTRAINT `fk_activities_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_activities_itinerary` FOREIGN KEY (`itinerary_id`) REFERENCES `itineraries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_activities_cost` CHECK ((`estimated_cost` >= 0)),
  CONSTRAINT `chk_activities_day` CHECK ((`day_number` between 1 and 60))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `password_resets` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `code_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `attempts` tinyint unsigned NOT NULL DEFAULT '0',
  `created_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_password_resets_user` (`user_id`,`created_at`),
  CONSTRAINT `fk_password_resets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `saved_destinations` (
  `user_id` int unsigned NOT NULL,
  `destination_id` int unsigned NOT NULL,
  `saved_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_id`,`destination_id`),
  KEY `idx_saved_destination` (`destination_id`),
  CONSTRAINT `fk_saved_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_saved_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `sync_operations` (
  `op_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` int unsigned NOT NULL,
  `entity_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_id` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` enum('create','update','delete') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('applied','conflict','rejected') COLLATE utf8mb4_unicode_ci NOT NULL,
  `result` json DEFAULT NULL,
  `processed_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`op_id`),
  KEY `idx_sync_ops_user` (`user_id`,`processed_at`),
  CONSTRAINT `fk_sync_ops_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `trip_destinations` (
  `trip_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `destination_id` int unsigned NOT NULL,
  `visit_order` smallint unsigned NOT NULL DEFAULT '0',
  `added_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`trip_id`,`destination_id`),
  KEY `idx_trip_destinations_destination` (`destination_id`),
  CONSTRAINT `fk_trip_destinations_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_trip_destinations_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `trips` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` int unsigned NOT NULL,
  `title` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `start_location` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `travellers` tinyint unsigned NOT NULL DEFAULT '1',
  `budget` decimal(12,2) NOT NULL DEFAULT '0.00',
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'LKR',
  `version` int unsigned NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_trips_user_active` (`user_id`,`deleted_at`,`start_date`),
  KEY `idx_trips_user_updated` (`user_id`,`updated_at`),
  CONSTRAINT `fk_trips_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_trips_budget` CHECK ((`budget` >= 0)),
  CONSTRAINT `chk_trips_currency` CHECK (regexp_like(`currency`,_utf8mb4'^[A-Z]{3}$')),
  CONSTRAINT `chk_trips_dates` CHECK ((`end_date` >= `start_date`)),
  CONSTRAINT `chk_trips_travellers` CHECK ((`travellers` between 1 and 50))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `full_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` char(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `country` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bio` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `preferred_currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'LKR',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  CONSTRAINT `chk_users_currency` CHECK (regexp_like(`preferred_currency`,_utf8mb4'^[A-Z]{3}$'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `destination_categories` (`id`, `name`, `slug`, `icon`, `description`, `sort_order`) VALUES (1,'Cultural Heritage','cultural-heritage','temple','Ancient cities, temples and colonial heritage',1);
INSERT INTO `destination_categories` (`id`, `name`, `slug`, `icon`, `description`, `sort_order`) VALUES (2,'Beaches & Coast','beaches-coast','beach','Golden beaches, surf breaks and whale watching',2);
INSERT INTO `destination_categories` (`id`, `name`, `slug`, `icon`, `description`, `sort_order`) VALUES (3,'Hill Country','hill-country','landscape','Tea estates, cool climate and scenic railways',3);
INSERT INTO `destination_categories` (`id`, `name`, `slug`, `icon`, `description`, `sort_order`) VALUES (4,'Wildlife & Safari','wildlife-safari','pets','National parks with elephants, leopards and birds',4);
INSERT INTO `destination_categories` (`id`, `name`, `slug`, `icon`, `description`, `sort_order`) VALUES (5,'Nature & Rainforest','nature-rainforest','forest','Rainforests, plains and mountain wilderness',5);
INSERT INTO `destination_categories` (`id`, `name`, `slug`, `icon`, `description`, `sort_order`) VALUES (6,'Adventure','adventure','hiking','Hikes, rafting, surfing and pilgrim trails',6);
INSERT INTO `destination_categories` (`id`, `name`, `slug`, `icon`, `description`, `sort_order`) VALUES (7,'City Life','city-life','location_city','Food, shopping, markets and modern Sri Lanka',7);

INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (1,1,'Sigiriya','sigiriya','Central','Matale','The iconic 5th-century Lion Rock fortress rising above the plains.','Sigiriya is a UNESCO World Heritage Site built by King Kashyapa in the 5th century. Climb past the famous frescoes, the Mirror Wall and the giant lion paws to the summit palace ruins, which offer sweeping views over forest and the water gardens below. Nearby Pidurangala Rock provides a quieter sunrise hike with a view of Sigiriya itself.','[\"Lion Rock summit\", \"Sigiriya frescoes\", \"Water gardens\", \"Pidurangala sunrise hike\"]','Year-round; driest January to April and June to September',2,22000.00,7.957000,80.760300,NULL,NULL,'Sigiriya',4.9,1,98,'Start the climb early to avoid midday heat and crowds. Carry water and wear comfortable shoes; there are many steep steps.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (2,3,'Ella','ella','Uva','Badulla','Laid-back hill town with tea estates, hikes and the Nine Arches Bridge.','Ella is a mountain village surrounded by tea plantations and misty peaks. Walk to Little Adam\'s Peak, hike Ella Rock, watch the blue train cross the Nine Arches Bridge and visit Ravana Falls. The train ride between Kandy and Ella is one of the most scenic rail journeys in Asia.','[\"Nine Arches Bridge\", \"Little Adam\'s Peak\", \"Ella Rock hike\", \"Scenic train ride\", \"Ravana Falls\"]','January to May for clearer skies; mornings are usually clearest',3,18000.00,6.866700,81.046600,NULL,NULL,'Ella, Sri Lanka',4.8,1,97,'Reserve observation-car train seats well ahead in peak season. Evenings are cool, so pack a light jacket.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (3,1,'Galle Fort','galle-fort','Southern','Galle','A living 17th-century Dutch fort of cobbled lanes, cafes and ramparts.','Galle Fort is a UNESCO-listed fortified old town first built by the Portuguese and extensively fortified by the Dutch. Stroll the ramparts at sunset, visit the lighthouse, browse boutiques and galleries, and explore colonial churches, museums and the old Dutch Hospital precinct.','[\"Rampart sunset walk\", \"Galle Lighthouse\", \"Dutch Hospital precinct\", \"Boutique cafes and galleries\"]','December to April (south-west coast dry season)',2,25000.00,6.027000,80.217000,NULL,NULL,'Galle Fort',4.8,1,95,'Walk the ramparts in the late afternoon. Dress modestly when visiting religious sites inside the fort.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (4,2,'Mirissa','mirissa','Southern','Matara','Palm-fringed beach famous for whale watching and sunsets.','Mirissa is a crescent-shaped beach on the south coast known for relaxed beach life, Coconut Tree Hill and seasonal whale and dolphin watching tours. Secret Beach and Parrot Rock are short walks away, and the town has many seafood restaurants along the sand.','[\"Whale watching\", \"Coconut Tree Hill\", \"Parrot Rock\", \"Secret Beach\", \"Beach seafood dinners\"]','November to April; whale watching season is typically December to April',3,20000.00,5.948300,80.471600,NULL,NULL,'Mirissa',4.7,1,93,'Choose a responsible whale-watching operator that keeps a safe distance from animals. Sea conditions can be rough from May to October.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (5,3,'Nuwara Eliya','nuwara-eliya','Central','Nuwara Eliya','Cool \"Little England\" highland town amid rolling tea estates.','Nuwara Eliya sits at around 1,900 metres and is known for its cool climate, colonial-era buildings, Gregory Lake and tea factories offering tours and tastings. It is a base for Horton Plains National Park and Hakgala Botanical Garden.','[\"Tea factory tour\", \"Gregory Lake\", \"Hakgala Botanical Garden\", \"Colonial architecture\"]','February to May; April is busy with the local holiday season',2,21000.00,6.949700,80.789100,NULL,NULL,'Nuwara Eliya',4.6,0,88,'Temperatures can drop sharply at night. Book early for April when the town hosts the holiday season.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (6,1,'Kandy','kandy','Central','Kandy','The cultural capital and home of the Temple of the Sacred Tooth Relic.','Kandy was the last royal capital of the Sinhalese kings. The Temple of the Sacred Tooth Relic (Sri Dalada Maligawa) is one of Buddhism\'s most important shrines. Walk around Kandy Lake, visit the Royal Botanical Gardens in Peradeniya and catch a traditional Kandyan dance performance.','[\"Temple of the Sacred Tooth Relic\", \"Kandy Lake\", \"Peradeniya Royal Botanical Gardens\", \"Kandyan dance show\"]','January to April; the Esala Perahera festival is usually held in July or August',2,19000.00,7.290600,80.633700,NULL,NULL,'Kandy',4.7,1,94,'Cover shoulders and knees and remove shoes at the temple. Perahera dates follow the lunar calendar, so confirm them before you travel.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (7,2,'Trincomalee','trincomalee','Eastern','Trincomalee','East-coast natural harbour with calm beaches, reefs and temples.','Trincomalee combines one of the world\'s great natural harbours with the beaches of Nilaveli and Uppuveli. Snorkel around Pigeon Island National Park, visit the clifftop Koneswaram Temple and look out for whales and dolphins in season.','[\"Pigeon Island snorkelling\", \"Nilaveli Beach\", \"Koneswaram Temple\", \"Fort Frederick\"]','April to September (east coast dry season)',3,18000.00,8.587400,81.215200,NULL,NULL,'Trincomalee',4.6,0,85,'The east coast is at its best when the south-west is rainy, making it a good alternative from May to September.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (8,4,'Yala National Park','yala-national-park','Southern','Hambantota','Sri Lanka\'s most famous safari park, known for leopards.','Yala National Park has one of the highest leopard densities in the world, alongside elephants, sloth bears, crocodiles and abundant birdlife. Jeep safaris usually run in the early morning and late afternoon from Tissamaharama or Kataragama.','[\"Leopard safari\", \"Elephants and sloth bears\", \"Birdwatching\", \"Coastal lagoons\"]','February to July; parts of the park often close for some weeks around September and October',2,30000.00,6.372500,81.518500,NULL,NULL,'Yala National Park',4.7,1,90,'Choose a licensed guide who respects park rules and wildlife distance. Check closure dates before booking.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (9,1,'Anuradhapura','anuradhapura','North Central','Anuradhapura','Sacred ancient capital with giant stupas and the Sri Maha Bodhi tree.','Anuradhapura was the first great capital of ancient Sri Lanka. Its sacred city includes the Sri Maha Bodhi, believed to be grown from a cutting of the tree under which the Buddha attained enlightenment, and monumental stupas such as Ruwanwelisaya and Jetavanaramaya.','[\"Sri Maha Bodhi\", \"Ruwanwelisaya stupa\", \"Jetavanaramaya\", \"Isurumuniya rock temple\"]','Year-round; June has the Poson festival',2,16000.00,8.311400,80.403700,NULL,NULL,'Anuradhapura',4.6,0,80,'Hire a bicycle to explore the large site. Wear white or light modest clothing at sacred sites.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (10,1,'Polonnaruwa','polonnaruwa','North Central','Polonnaruwa','Well-preserved medieval capital with the Gal Vihara Buddha statues.','Polonnaruwa was the second capital of Sri Lanka and is one of the best preserved ancient cities in the country. Highlights include the Royal Palace, the Quadrangle and the Gal Vihara rock-cut Buddha statues, all within easy cycling distance.','[\"Gal Vihara\", \"The Quadrangle\", \"Royal Palace ruins\", \"Parakrama Samudra reservoir\"]','Year-round; mornings are cooler for cycling',1,15000.00,7.940300,81.018800,NULL,NULL,'Polonnaruwa',4.6,0,78,'Combine with Minneriya National Park for an evening elephant safari.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (11,1,'Dambulla Cave Temple','dambulla-cave-temple','Central','Matale','Rock cave temple complex filled with ancient murals and Buddha statues.','The Dambulla Cave Temple (Golden Temple of Dambulla) is a UNESCO World Heritage Site with five caves containing more than 150 Buddha statues and extensive painted ceilings. It is a short drive from Sigiriya.','[\"Five painted caves\", \"Golden Temple\", \"Rock-top views\"]','Year-round',1,14000.00,7.856700,80.649200,NULL,NULL,'Dambulla cave temple',4.5,0,76,'Remove shoes and hats before entering the caves. Visit early before tour groups arrive.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (12,6,'Arugam Bay','arugam-bay','Eastern','Ampara','World-class surf town with a relaxed, bohemian vibe.','Arugam Bay is one of Asia\'s best-known surf destinations, with point breaks for all levels such as Main Point, Whisky Point and Peanut Farm. Lagoon safaris and the nearby Kumana National Park add wildlife to the beach days.','[\"Surfing Main Point\", \"Whisky Point\", \"Lagoon safari\", \"Kumana National Park\"]','April to October (east coast surf season)',4,17000.00,6.840000,81.836000,NULL,NULL,'Arugam Bay',4.6,0,82,'Beginners should take lessons at the gentler breaks. Many businesses close outside the surf season.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (13,5,'Horton Plains National Park','horton-plains','Central','Nuwara Eliya','High plateau of grasslands and cloud forest ending at World\'s End.','Horton Plains is a highland plateau and UNESCO-listed area known for the World\'s End escarpment, Baker\'s Falls and endemic wildlife such as the sambar deer. A circular trail of about nine kilometres takes most visitors three to four hours.','[\"World\'s End viewpoint\", \"Baker\'s Falls\", \"Cloud forest trail\", \"Sambar deer\"]','January to March for the clearest views; arrive early before the mist',1,20000.00,6.802000,80.807000,NULL,NULL,'Horton Plains National Park',4.7,0,84,'Start at dawn as clouds often cover World\'s End by late morning. Plastic is restricted inside the park.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (14,4,'Udawalawe National Park','udawalawe-national-park','Sabaragamuwa','Ratnapura','Open grasslands with reliable sightings of large elephant herds.','Udawalawe National Park is centred on a large reservoir and is one of the best places in Asia to see wild Asian elephants. The nearby Elephant Transit Home rehabilitates orphaned calves before releasing them into the wild.','[\"Elephant herds\", \"Elephant Transit Home feeding\", \"Water buffalo and crocodiles\", \"Raptors and birdlife\"]','Year-round; May to September is often excellent',1,24000.00,6.474000,80.899000,NULL,NULL,'Udawalawe National Park',4.6,0,79,'Afternoon safaris often see elephants near the reservoir. Bring binoculars and a hat.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (15,2,'Bentota','bentota','Southern','Galle','Resort beach town for water sports, river safaris and gardens.','Bentota offers long golden beaches, the Bentota River for boat safaris through mangroves, water sports, and the famous Brief Garden and Lunuganga estate designed by the Bawa brothers.','[\"Bentota River safari\", \"Water sports\", \"Lunuganga estate\", \"Turtle hatcheries nearby\"]','November to April',2,26000.00,6.421000,80.000000,NULL,NULL,'Bentota',4.5,0,74,'Only swim at beaches with lifeguards or calm conditions and follow red-flag warnings.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (16,2,'Unawatuna','unawatuna','Southern','Galle','Sheltered bay beach near Galle with snorkelling and jungle beaches.','Unawatuna is a sheltered bay close to Galle Fort, popular for swimming, snorkelling and diving. Visit the Japanese Peace Pagoda, Jungle Beach and the Rumassala hill.','[\"Unawatuna Bay\", \"Jungle Beach\", \"Japanese Peace Pagoda\", \"Snorkelling\"]','November to April',2,21000.00,6.010000,80.249000,NULL,NULL,'Unawatuna',4.5,0,75,'Combine with a half day in Galle Fort, just a short tuk-tuk ride away.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (17,6,'Adam\'s Peak (Sri Pada)','adams-peak','Sabaragamuwa','Ratnapura','Sacred mountain climbed overnight by pilgrims for sunrise.','Adam\'s Peak (Sri Pada) is a 2,243-metre mountain revered by Buddhists, Hindus, Muslims and Christians. Pilgrims climb thousands of steps through the night from Dalhousie to watch the sunrise and the peak\'s triangular shadow.','[\"Night pilgrimage climb\", \"Sunrise from the summit\", \"Peak shadow\", \"Sacred footprint shrine\"]','Pilgrimage season, usually December to May',1,15000.00,6.809600,80.499400,NULL,NULL,'Adam\'s Peak',4.7,0,83,'Start the climb around 2am to reach the top for sunrise. Bring warm layers for the summit and a torch.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (18,1,'Jaffna','jaffna','Northern','Jaffna','Tamil cultural heartland with temples, islands and distinct cuisine.','Jaffna offers a different side of Sri Lanka, with the Nallur Kandaswamy Kovil, the Dutch-built Jaffna Fort, island hopping to Nainativu and Delft, and famous Jaffna crab curry and spicy cuisine.','[\"Nallur Kandaswamy Kovil\", \"Jaffna Fort\", \"Nainativu island\", \"Jaffna cuisine\"]','January to September; the Nallur festival is usually in July or August',3,16000.00,9.661500,80.025500,NULL,NULL,'Jaffna',4.5,0,72,'Men usually remove shirts when entering Nallur temple. Try a traditional Jaffna crab curry.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (19,6,'Kitulgala','kitulgala','Sabaragamuwa','Kegalle','Rainforest river valley for white-water rafting and canyoning.','Kitulgala on the Kelani River is Sri Lanka\'s white-water rafting hub, with grade 2-3 rapids, canyoning, jungle treks and birdwatching in the surrounding rainforest.','[\"White-water rafting\", \"Canyoning\", \"Rainforest treks\", \"Birdwatching\"]','Year-round; water levels are often best May to December',1,22000.00,6.989000,80.418000,NULL,NULL,'Kitulgala',4.5,0,70,'Use operators that provide helmets, life jackets and trained guides. Leeches are common after rain.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (20,5,'Sinharaja Forest Reserve','sinharaja-forest-reserve','Sabaragamuwa','Ratnapura','UNESCO-listed tropical rainforest rich in endemic species.','Sinharaja is the country\'s last viable area of primary tropical rainforest and a biodiversity hotspot, home to many endemic birds, amphibians and plants. Guided walks reveal mixed-species bird flocks and waterfalls.','[\"Guided rainforest trek\", \"Endemic birds\", \"Waterfalls\", \"Rich biodiversity\"]','January to April and August to September are usually drier',2,18000.00,6.410000,80.480000,NULL,NULL,'Sinharaja Forest Reserve',4.6,0,68,'Hire a local guide at the entrance and wear leech socks. Expect rain at any time of year.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (21,7,'Colombo','colombo','Western','Colombo','The vibrant commercial capital with food, markets and seafront.','Colombo blends colonial landmarks, temples, modern shopping and an energetic food scene. Explore the Pettah markets, Gangaramaya Temple, Galle Face Green at sunset and the Colombo National Museum.','[\"Galle Face Green\", \"Gangaramaya Temple\", \"Pettah markets\", \"National Museum\", \"Street food\"]','December to March; year-round city destination',2,24000.00,6.927100,79.861200,NULL,NULL,'Colombo',4.4,0,86,'Use metered tuk-tuks or ride-hailing apps. Galle Face Green is best for street food at sunset.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (22,4,'Minneriya National Park','minneriya-national-park','North Central','Polonnaruwa','Home of \"The Gathering\", one of Asia\'s largest elephant congregations.','Minneriya National Park surrounds an ancient reservoir. In the dry season, large numbers of elephants gather on the receding shoreline to graze, an event known as The Gathering. Nearby Kaudulla and Hurulu Eco Park are alternatives depending on where herds are moving.','[\"The Elephant Gathering\", \"Ancient Minneriya tank\", \"Evening jeep safari\"]','July to October for the elephant gathering',1,23000.00,8.036000,80.827000,NULL,NULL,'Minneriya National Park',4.6,0,77,'Ask your driver which park the herds are currently in; elephants move between Minneriya, Kaudulla and Hurulu.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (23,2,'Pasikudah','pasikudah','Eastern','Batticaloa','Shallow, calm lagoon-like bay ideal for families and swimming.','Pasikudah has one of the longest stretches of shallow reef-protected coastline in Asia, letting swimmers wade far from the shore in calm, clear water. It is quieter than the south coast and has several resorts.','[\"Shallow calm bay\", \"Snorkelling\", \"Kalkudah Beach\", \"Family-friendly swimming\"]','April to September (east coast dry season)',2,22000.00,7.929000,81.561000,NULL,NULL,'Pasikudah',4.4,0,66,'The calm water is excellent for children; still supervise swimmers and use reef-safe sunscreen.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');
INSERT INTO `destinations` (`id`, `category_id`, `name`, `slug`, `province`, `district`, `short_description`, `description`, `highlights`, `best_time_to_visit`, `recommended_duration_days`, `avg_daily_cost_lkr`, `latitude`, `longitude`, `image_url`, `image_attribution`, `wiki_title`, `rating`, `is_featured`, `popularity_score`, `travel_tips`, `created_at`, `updated_at`) VALUES (24,5,'Knuckles Mountain Range','knuckles-mountain-range','Central','Matale','Rugged, misty peaks with remote villages and trekking trails.','The Knuckles Mountain Range is part of the Central Highlands UNESCO World Heritage Site. Multi-day treks pass cloud forests, waterfalls, terraced paddy fields and traditional villages such as Meemure.','[\"Multi-day trekking\", \"Meemure village\", \"Cloud forest\", \"Waterfalls\"]','January to April',2,17000.00,7.450000,80.800000,NULL,NULL,'Knuckles Mountain Range',4.6,0,64,'Trekking with a registered local guide is strongly recommended; weather changes quickly.','2026-11-27 15:13:36.816','2026-11-27 15:13:36.816');

SET FOREIGN_KEY_CHECKS = 1;
