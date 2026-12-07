"""
Rate limiter (slowapi), kept in its own file so both main.py and the routes
can import it without a circular import.

Counts are kept in memory. That is fine for one server process. If you run
several workers (Gunicorn on Lightsail), each worker counts separately, so the
real limit becomes "5 x number of workers". For a contact form that is OK.
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

# get_remote_address = the client's IP. Behind Render / Nginx, Uvicorn fills
# this from the X-Forwarded-For header (see --proxy-headers in the start command).
limiter = Limiter(key_func=get_remote_address)
