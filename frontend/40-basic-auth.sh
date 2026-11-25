#!/bin/sh
set -e

if [ -z "$BASIC_AUTH_USER" ] || [ -z "$BASIC_AUTH_PASSWORD" ]; then
  echo "BASIC_AUTH_USER und BASIC_AUTH_PASSWORD müssen gesetzt sein" >&2
  exit 1
fi

printf "%s:%s\n" "$BASIC_AUTH_USER" "$(openssl passwd -apr1 "$BASIC_AUTH_PASSWORD")" > /etc/nginx/.htpasswd