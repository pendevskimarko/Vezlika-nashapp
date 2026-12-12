-- Seed data: 15 DEMO places in Skopje (10 restaurants, 5 theaters)
-- All entries are marked as (Демо) in the address field.
-- Run this in Supabase SQL Editor after schema.sql.

INSERT INTO places (name, type, cuisine, price_level, avg_price, lat, lng, address, capacity, image_url)
VALUES
  -- 10 Демо ресторани во Скопје
  (
    'Стара Куќа',
    'restaurant',
    'Македонска традиционална',
    '€€',
    1100,
    41.9998,
    21.4368,
    'ул. Филип Втори Македонски 14, Скопје (Демо)',
    60,
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Џино',
    'restaurant',
    'Италијанска',
    '€€',
    1200,
    41.9949,
    21.4316,
    'Плоштад Македонија, ГТЦ приземје, Скопје (Демо)',
    70,
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Пелистер',
    'restaurant',
    'Интернационална и медитеранска',
    '€€€',
    1800,
    41.9958,
    21.4311,
    'Плоштад Македонија бб, Скопје (Демо)',
    80,
    'https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Дебар Маало Мезе Бар',
    'restaurant',
    'Македонска и скара',
    '€',
    750,
    42.0005,
    21.4215,
    'ул. Орце Николов 98, Дебар Маало, Скопје (Демо)',
    45,
    'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'La Terrazza',
    'restaurant',
    'Италијанска',
    '€€',
    1350,
    41.9964,
    21.4328,
    'Кеј 13 Ноември бб, Скопје (Демо)',
    55,
    'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Скопски Мерак',
    'restaurant',
    'Македонска традиционална',
    '€€',
    1050,
    42.0012,
    21.4198,
    'ул. Дебарца 51, Дебар Маало, Скопје (Демо)',
    90,
    'https://images.unsplash.com/photo-1544148103-0773bf10d330?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Сушико',
    'restaurant',
    'Јапонска и суши',
    '€€€',
    2100,
    41.9977,
    21.4254,
    'ул. Аминта Трети 29, Скопје (Демо)',
    36,
    'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Чардак Водно',
    'restaurant',
    'Македонска и домашна кујна',
    '€',
    850,
    41.9815,
    21.4202,
    'ул. Тодор Александров 74, Водно, Скопје (Демо)',
    65,
    'https://images.unsplash.com/photo-1466978913421-dad2ebd01d17?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Amigos Cantina',
    'restaurant',
    'Мексиканска',
    '€€',
    1150,
    41.9942,
    21.4285,
    'ул. Македонија 21, Центар, Скопје (Демо)',
    50,
    'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Дион',
    'restaurant',
    'Медитеранска и морска храна',
    '€€€',
    1950,
    41.9959,
    21.4342,
    'Кеј 13 Ноември 10, Центар, Скопје (Демо)',
    75,
    'https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?auto=format&fit=crop&w=900&q=80'
  ),

  -- 5 Демо театри во Скопје
  (
    'Македонски народен театар (МНТ)',
    'theater',
    'Драма и класичен театар',
    '€€',
    600,
    41.9978,
    21.4335,
    'Кеј Димитар Влахов бб, Скопје (Демо)',
    450,
    'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Драмски театар Скопје',
    'theater',
    'Современа драма и комедија',
    '€',
    400,
    42.0029,
    21.4024,
    'ул. Шекспирова 15, Карпош 2, Скопје (Демо)',
    320,
    'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Театар Комедија',
    'theater',
    'Комедија и сатира',
    '€',
    450,
    41.9961,
    21.4375,
    'бул. Крсте Мисирков 5, Скопје (Демо)',
    280,
    'https://images.unsplash.com/photo-1514306191717-452ec28c7814?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Национална опера и балет (НОБ)',
    'theater',
    'Опера, балет и мјузикл',
    '€€€',
    1200,
    41.9973,
    21.4366,
    'Кеј Димитар Влахов 19, Скопје (Демо)',
    600,
    'https://images.unsplash.com/photo-1580809361436-42a7ec204889?auto=format&fit=crop&w=900&q=80'
  ),
  (
    'Театар за деца и младинци',
    'theater',
    'Семејни и детски претстави',
    '€',
    300,
    41.9927,
    21.4282,
    'ул. Димитрија Чуповски 18, Скопје (Демо)',
    180,
    'https://images.unsplash.com/photo-1460723237483-7a6dc9d0b212?auto=format&fit=crop&w=900&q=80'
  )
ON CONFLICT (name) DO NOTHING;
