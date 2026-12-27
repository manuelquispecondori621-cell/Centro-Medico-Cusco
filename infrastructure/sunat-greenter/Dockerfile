FROM php:8.3-cli-alpine

RUN apk add --no-cache \
    libxml2-dev \
    libzip-dev \
    oniguruma-dev \
    openssl \
    curl \
    unzip \
  && docker-php-ext-install -j$(nproc) soap xml dom mbstring zip \
  && rm -rf /var/cache/apk/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY infrastructure/sunat-greenter/composer.json /app/composer.json
RUN composer install --no-dev --no-interaction --prefer-dist

COPY infrastructure/sunat-greenter/index.php /app/index.php
COPY infrastructure/sunat-greenter/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh && mkdir -p /certs

EXPOSE 8000
ENTRYPOINT ["/app/entrypoint.sh"]
