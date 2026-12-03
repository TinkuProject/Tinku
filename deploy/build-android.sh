#!/usr/bin/env bash
set -Eeuo pipefail

: "${ANDROID_BUILD_NUMBER:?Falta ANDROID_BUILD_NUMBER}"
: "${ANDROID_VERSION_NAME:?Falta ANDROID_VERSION_NAME}"
: "${DART_DEFINES:?Falta DART_DEFINES}"

build_log="$(mktemp "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/tinku-android-build.XXXXXX")"
trap 'rm -f -- "$build_log"' EXIT

# Flutter already retries downloads immediately. One delayed retry gives a
# temporary repository rate limit or server outage time to clear.
for attempt in 1 2; do
  if flutter build apk --release \
    --build-name="$ANDROID_VERSION_NAME" \
    --build-number="$ANDROID_BUILD_NUMBER" \
    --dart-define-from-file="$DART_DEFINES" 2>&1 | tee "$build_log"; then
    exit 0
  else
    pipeline_status=("${PIPESTATUS[@]}")
  fi

  if (( pipeline_status[1] != 0 )); then
    exit "${pipeline_status[1]}"
  fi
  build_status="${pipeline_status[0]}"
  # Classify only the last Gradle attempt: an earlier HTTP error followed by
  # Flutter's own retry must not cause a later compilation error to be retried.
  if ! awk '
    /Retrying Gradle Build:/ { transient_http = 0 }
    /Received status code (429|500|502|503|504)([^0-9]|$)/ { transient_http = 1 }
    END { exit !transient_http }
  ' "$build_log"; then
    exit "$build_status"
  fi
  if (( attempt == 2 )); then
    echo '::error::El repositorio de dependencias sigue rechazando descargas. Se agoto el reintento; revisar el servicio antes de volver a ejecutar.' >&2
    exit "$build_status"
  fi

  echo '::warning::Fallo HTTP temporal descargando dependencias Android. Se reintentara una vez dentro de 120 segundos.' >&2
  sleep 120
done
