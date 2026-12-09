#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Sona Arcade Quest: speaks for the Linux app, with the voice chosen for all
# your apps (app_voices.py: Speech Dispatcher, or eSpeak NG).
# It reads lines on standard input:
#   SAY <rate> <0 or 1 for urgent> <text>    speak (urgent stops what is being said)
#   STOP                                     be quiet
import os
import select
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import app_voices  # noqa: E402


def main():
    queue, current = [], None
    buf = b""
    while True:
        ready, _, _ = select.select([sys.stdin.buffer], [], [], 0.08)
        if ready:
            data = os.read(sys.stdin.fileno(), 65536)
            if not data:
                app_voices.stop_all()
                return
            buf += data
            while b"\n" in buf:
                line, buf = buf.split(b"\n", 1)
                line = line.decode("utf-8", "replace")
                if line == "STOP":
                    queue.clear()
                    app_voices.stop_all()
                    current = None
                elif line.startswith("SAY "):
                    parts = line.split(" ", 3)
                    if len(parts) < 4:
                        continue
                    rate = int(parts[1]) if parts[1].isdigit() else 175
                    if parts[2] == "1":
                        queue.clear()
                        app_voices.stop_all()
                        current = None
                    queue.append((parts[3], rate))
        if queue and (current is None or current.poll() is not None):
            text, rate = queue.pop(0)
            try:
                current = app_voices.start(text, rate)
            except OSError:
                current = None


if __name__ == "__main__":
    main()
