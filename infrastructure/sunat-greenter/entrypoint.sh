#!/bin/sh
set -eu

mkdir -p /certs /tmp/greenter-certs

# En modo prueba (SUNAT Beta) generamos un certificado autofirmado RSA 2048 si no existe
if [ ! -f /certs/certificate.pem ] && [ ! -f /certs/certificate.pfx ] && [ ! -f /certs/certificate.p12 ]; then
  if [ "${SUNAT_ENV:-prueba}" = "prueba" ]; then
    if [ ! -f /tmp/greenter-certs/beta.pem ]; then
      openssl req -x509 -nodes -newkey rsa:2048 \
        -keyout /tmp/greenter-certs/beta.key \
        -out /tmp/greenter-certs/beta.crt \
        -days 3650 \
        -subj "/C=PE/ST=Cusco/L=Cusco/O=Centro Medico Cusco Beta/CN=20000000001" >/dev/null 2>&1
      cat /tmp/greenter-certs/beta.key /tmp/greenter-certs/beta.crt > /tmp/greenter-certs/beta.pem
      chmod 600 /tmp/greenter-certs/beta.pem
    fi
  fi
fi

# Si el usuario monta un .pfx o .p12 (CDT de SUNAT), convertirlo a .pem en /tmp al arrancar
PFX_FILE=""
if [ -f /certs/certificate.pfx ]; then
  PFX_FILE="/certs/certificate.pfx"
elif [ -f /certs/certificate.p12 ]; then
  PFX_FILE="/certs/certificate.p12"
fi

if [ -n "$PFX_FILE" ]; then
  PASS="${SUNAT_CERT_PASS:-}"
  openssl pkcs12 -in "$PFX_FILE" -nodes -out /tmp/greenter-certs/prod.pem -passin "pass:${PASS}" -legacy 2>/dev/null \
    || openssl pkcs12 -in "$PFX_FILE" -nodes -out /tmp/greenter-certs/prod.pem -passin "pass:${PASS}"
  chmod 600 /tmp/greenter-certs/prod.pem
fi

export PHP_CLI_SERVER_WORKERS=4
exec php -S 0.0.0.0:8000 /app/index.php
