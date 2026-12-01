#!/bin/sh
set -eu
collector=/usr/local/libexec/hardware-health

if [ "${1-}" = "--scheduled" ]; then
    status=0
    diagnostics=$("$collector" --scheduled 2>&1) || status=$?
    if [ -n "$diagnostics" ]; then
        if ! /usr/bin/logger -p daemon.warning -t hardware-health -- "$diagnostics"; then
            printf '%s\n' "$diagnostics" >&2
        fi
    fi
    exit "$status"
fi

exec "$collector" "$@"
