## V9: incremental discovery

Новият `/api/discover-chunk` разделя откриването по доставчик и малки части, за да няма една 180-секундна заявка.

# Product Sync Multi-Source Robot V6

Поддържани източници:
- mma.bg
- szfighters.com
- kmsport.bg
- leaderfitness.net

## Какво е новото във V6
- MMA.bg category index се чете автоматично, така че не сме ограничени до 1 или 6 hardcoded категории.
- Всяка MMA категория се обхожда и през pagination страниците; това е важно за категории със 100+ продукта.
- Статичните category seeds остават като fallback.
- От MMA product breadcrumb се връща categoryPath за WordPress йерархията.
- Извличат се атрибути от select/spec таблици: размер, цвят, тегло/грамаж и други.
- Ако structured price е 0.00, robot-ът търси реалната положителна цена, видима на продуктовата страница.
- Един проблемен category URL не прекъсва целия MMA scan.

## Vercel
Замени кода в текущия Vercel robot project с този пакет и Deploy. Можеш да запазиш същия домейн.

## API
- GET /api/discover — всички открити product URLs + source
- POST /api/batch — пълни product данни за подадените URL-и
- GET /api/product?url=... — тест на един продукт

## WordPress
Използвай Product Sync Bridge V6.

След deploy задължително: WooCommerce -> Product Sync -> „Сканирай всички източници наново“, за да се изтрие старата непълна queue и да се открият всички MMA pagination страници.


V6: по-пълно откриване чрез sitemap/category pagination за MMA.bg и KMSPORT, плюс canonical URL cleanup.


## V7
- WooCommerce sitemap-ите се обхождат рекурсивно, включително вложени sitemap index-и.
- MMA.bg открива нови вложени категории и по време на crawl-а, не само от началната sitemap страница.
- Увеличени са безопасните pagination/category лимити за големи каталози.
- KMSPORT обхожда повече категории и страници.
- URL нормализацията премахва trailing %20/space.


V9: MMA.bg и KMSPORT вече се сканират по една страница на заявка, за да няма дълго висене на първата стъпка.


V10: discover-chunk приема limit (по подразбиране 50). WooCommerce discovery чете само product sitemap файловете, вместо всички WP sitemap-и при всяка заявка. Това намалява timeout/503 натоварването значително.
