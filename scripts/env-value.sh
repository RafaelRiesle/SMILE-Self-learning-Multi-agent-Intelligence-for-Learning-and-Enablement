#!/usr/bin/env bash
# Print the value of one variable from .env the way docker compose reads it: the last line wins, surrounding
# quotes are removed, and " # comment" is stripped from unquoted values. Prints nothing if it is missing.
# For command substitution only (Makefile, doctor.sh): the output may be a secret, never echo it.
# Usage: scripts/env-value.sh NAME [FILE]

set -u

name=$1
file=${2:-.env}
[ -f "$file" ] || exit 0

line=$(grep -E "^[[:space:]]*${name}[[:space:]]*=" "$file" | tail -n 1)
[ -n "$line" ] || exit 0
value=${line#*=}
value=${value#"${value%%[![:space:]]*}"}
case $value in
\"*)
	value=${value#\"}
	value=${value%%\"*}
	;;
\'*)
	value=${value#\'}
	value=${value%%\'*}
	;;
*)
	value=${value%%[[:space:]]#*}
	value=${value%"${value##*[![:space:]]}"}
	;;
esac
printf '%s' "$value"
