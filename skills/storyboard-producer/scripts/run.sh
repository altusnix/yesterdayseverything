#!/bin/sh
# Both skills use the same commands. They live in video-producer.
exec sh "$(cd "$(dirname "$0")" && pwd -P)/../../video-producer/scripts/run.sh" "$@"
