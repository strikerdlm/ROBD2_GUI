"""Environics 6202-1 Remote Communications, status and program readback only."""

import math
import re
import time
from datetime import datetime

from serial import Serial, SerialException
from serial.tools.list_ports import comports


# Do not infer a writable range from the live monitor. Preserve the previous
# telemetry envelope, but mark values outside the supported profile range.
PLAN_LIMIT = 34_000
LIVE_LIMIT = 35_000
RUN = "GET RUN ALL"
IDLE_QUERIES = {"GET MASKFLOW", "GET O2FAILFLOW"}
QUERIES = {
    "GET INFO", "GET STATUS", "GET O2 STATUS", *IDLE_QUERIES,
    *(f"GET RUN {field}" for field in (
        "ALL", "O2CONC", "BLPRESS", "SPO2", "PULSE", "ALT", "FINALALT",
        "ELTIME", "REMTIME",
    )),
    *(f"GET ADC {n}" for n in range(1, 17)),
    *(f"GET MFC {n}" for n in range(10)),
}


class InvalidReply(ValueError):
    """A complete reply was received but cannot be used."""


def port_details() -> list[dict]:
    """Show OS adapter hints without requesting serial numbers or opening ports."""
    result = []
    for item in sorted(comports()):
        description = item.description if item.description not in ("n/a", item.device) else None
        usb = None
        if item.vid is not None and item.pid is not None:
            usb = f"{item.vid:04X}:{item.pid:04X}"
        result.append({"name": item.device, "description": description, "usb": usb})
    return result


def ports() -> list[str]:
    return [item["name"] for item in port_details()]


def open_port(name: str) -> Serial:
    return Serial(name, baudrate=9600, bytesize=8, parity="N", stopbits=1,
                  timeout=1, write_timeout=1)


def program_query(slot: int, step: int) -> str:
    if type(slot) is not int or type(step) is not int or not (1 <= slot <= 20 and 0 <= step <= 98):
        raise ValueError("invalid_program")
    return f"PROG {slot} {step or 'NAME'} ?"


def program_reply(step: int, reply: str) -> dict:
    if not step:
        if len(reply) > 11 or reply == "OK":
            raise InvalidReply("invalid_program")
        return {"name": reply}
    if re.fullmatch(r"END(?: +0(?:\.0+)? +0(?:\.0+)?)?", reply):
        return {"mode": "END"}
    match = re.fullmatch(r"(HLD|CHG) +([0-9]+(?:\.[0-9]+)?) +([0-9]+(?:\.[0-9]+)?)", reply)
    if match:
        mode, altitude, value = match.groups()
        if 0 <= number(altitude) <= PLAN_LIMIT and 0 < number(value) <= 60000:
            return {"mode": mode, "altitude": number(altitude), "value": number(value)}
    raise InvalidReply("invalid_program")


def query(port: Serial, command: str, frame: dict | None = None) -> str:
    if command not in QUERIES and not re.fullmatch(
        r"PROG (?:[1-9]|1[0-9]|20) (?:NAME|[1-9]|[1-8][0-9]|9[0-8]) \?", command
    ):
        raise ValueError("unsupported_query")
    request = (command + "\r\n").encode("ascii")
    start = time.monotonic()
    data = b""
    try:
        if port.write(request) != len(request):
            raise SerialException("Incomplete write")
        data = port.read_until(b"\n", 256)
    finally:
        if frame is not None:
            frame.update(command=command, responseHex=data.hex(), ts=time.time_ns() // 1_000_000,
                         elapsedMs=round((time.monotonic() - start) * 1000, 2))
    if not data.endswith(b"\r\n"):
        # Do not send another query on a link where a late response could
        # be mistaken for a reply to a different command.
        raise SerialException("Incomplete response")
    try:
        text = data[:-2].decode("ascii").strip()
    except UnicodeDecodeError as exc:
        raise InvalidReply("invalid_reply") from exc
    if re.fullmatch(r"ERR\d{1,3}", text):
        raise InvalidReply(text)
    if not text or not text.isprintable():
        raise InvalidReply("invalid_reply")
    return text


def number(text: str) -> float:
    if not re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", text):
        raise InvalidReply("invalid_number")
    value = float(text)
    if not math.isfinite(value):
        raise InvalidReply("invalid_number")
    return value


def oximeter(text: str, minimum: float, maximum: float) -> float | None:
    if text in ("", "-", "--", "---", "N/A"):
        return None
    value = number(text)
    # A missing probe often reports zero. Never clamp it to a plausible reading.
    return value if value != 0 and minimum <= value <= maximum else None


def parse_run(reply: str) -> dict:
    fields = [part.strip() for part in reply.split(",")]
    if len(fields) != 10:
        raise InvalidReply("invalid_reply")
    clock, program, altitude, target, o2, pressure, elapsed, remaining, spo2, pulse = fields
    try:
        # The guide specifies hyphens, its examples use colons. The clock
        # has no timezone, so preserve it separately from acquisition UTC.
        datetime.strptime(clock.replace(":", "-"), "%m-%d-%y %H-%M-%S")
    except ValueError as exc:
        raise InvalidReply("invalid_clock") from exc
    if not re.fullmatch(r"\d{1,2}", program) or (int(program) > 20 and int(program) != 99):
        raise InvalidReply("invalid_program")
    concentration = number(o2)
    if not 0 <= concentration <= 100:
        raise InvalidReply("invalid_o2")
    # Altitudes and step times are only valid during a program. Program
    # number 99 is flight simulator tracking per the communication guide.
    step = [number(v) for v in (altitude, target, elapsed, remaining)] if int(program) else [None] * 4
    if int(program) and (min(step) < 0 or max(step[:2]) > LIVE_LIMIT):
        raise InvalidReply("invalid_step")
    return {
        "deviceTime": clock, "program": int(program),
        "altitude": step[0], "target": step[1], "o2": concentration,
        "pressure": number(pressure), "elapsed": step[2], "remaining": step[3],
        "spo2": oximeter(spo2, 0, 100), "pulse": oximeter(pulse, 30, 250),
        **({"outsidePlan": True} if int(program) and max(step[:2]) > PLAN_LIMIT else {}),
        "raw": reply,
    }
