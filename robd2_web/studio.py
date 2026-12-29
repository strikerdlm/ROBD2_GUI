"""One read-only, link-scoped program snapshot. No serial control operations."""

from uuid import uuid4


def identity(check):
    if not check:
        return None
    return next((r["reply"] for r in check["readings"] if r["command"] == "GET INFO"), None)


def identifiable(info):
    """Require the model, firmware and instrument ID in GET INFO before mapping units."""
    fields = [part.strip() for part in (info or "").split(",")]
    return len(fields) == 3 and fields[0] in ("6202", "6202-1") and all(fields)


def legacy_modes(info: str) -> bool:
    # The 6202-1 command table omits program mode. Even a recognized
    # legacy version requires an explicit operator check on the panel.
    fields = [item.strip() for item in info.split(",")]
    return identifiable(info) and fields[0] == "6202" and fields[1].startswith("1.00-")


def begin(slot, check, ts):
    return {"id": uuid4().hex, "slot": slot, "name": "", "started": ts, "ts": ts,
            "identity": identity(check), "steps": [], "complete": False, "frames": []}


def next_row(scan, slot, step, ticket):
    return (scan and not scan["complete"] and "error" not in scan and scan["slot"] == slot
            and scan["id"] == ticket and step == len(scan["frames"]))


def append(scan, step, frame, row):
    # Each GET is independently checked for an idle device. Keep immutable
    # snapshots because state responses may be serialized outside the port lock.
    result = {**scan, "frames": [*scan["frames"], frame], "ts": frame["ts"]}
    if not step:
        result["name"] = row["name"]
    elif row["mode"] == "END":
        result["complete"] = True
    else:
        result["steps"] = [*scan["steps"], row]
        result["complete"] = step == 98  # the next slot is a fixed END
    return result


def mark_time(samples, started, pressed, receipt):
    """Use the browser event only when consistent with this workstation's clock."""
    valid = pressed is not None and started <= pressed <= receipt and receipt - pressed <= 5000
    ts = pressed if valid else receipt
    last = samples[-1]
    sample = next((s for s in reversed(samples) if s["ts"] <= ts), last)
    uncertain = (not 0 <= ts - sample["ts"] <= 3500
                 or (pressed is not None and not valid) or ts < started
                 or last["ts"] > receipt)
    audit = {"receivedAt": receipt, "sampleAt": sample["ts"],
             "timing": "uncertain" if uncertain else "press" if valid else "receipt"}
    if pressed is not None:
        audit["pressedAt"] = pressed
    return ts, sample["seq"], audit
