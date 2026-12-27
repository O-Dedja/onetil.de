"""Retry transient network faults. HTTP status errors are never retried."""

import time
from urllib.error import HTTPError


def with_retry(call, attempts=3, wait=10):
    for attempt in range(1, attempts + 1):
        try:
            return call()
        except HTTPError:
            raise
        except OSError:
            if attempt == attempts:
                raise
            time.sleep(wait * attempt)
