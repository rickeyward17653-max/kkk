FROM php:8.3-apache
WORKDIR /var/www/html
RUN apt-get update && apt-get install -y git unzip libzip-dev libpng-dev libonig-dev libxml2-dev \
  && docker-php-ext-install pdo pdo_mysql zip gd mbstring xml \
  && a2enmod rewrite \
  && sed -i 's!/var/www/html!/var/www/html/public!g' /etc/apache2/sites-available/000-default.conf /etc/apache2/apache2.conf \
  && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY . .
RUN composer install --no-dev --optimize-autoloader --no-interaction || composer install --no-interaction \
  && mkdir -p storage bootstrap/cache \
  && chown -R www-data:www-data storage bootstrap/cache \
  && chmod -R ug+rw storage bootstrap/cache
EXPOSE 8080
CMD ["sh", "-lc", "php artisan key:generate --force >/dev/null 2>&1 || true; php artisan storage:link >/dev/null 2>&1 || true; php artisan config:cache >/dev/null 2>&1 || true; apache2-foreground"]
