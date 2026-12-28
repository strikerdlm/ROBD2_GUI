"""Replay captured serial transactions through the actual parser, without I/O."""

from . import protocol


class TracePort:
    """A pySerial substitute for tests. Never opens a port or issues a command."""

    def __init__(self, frames):
        self.frames = iter(frames)
        self.expected = None

    def write(self, request):
        item = next(self.frames)
        if request != (item["command"] + "\r\n").encode("ascii"):
            raise ValueError("trace_mismatch")
        self.expected = bytes.fromhex(item["responseHex"])
        return len(request)

    def read_until(self, delimiter, size):
        data, self.expected = self.expected, None
        if data is None:
            raise ValueError("trace_mismatch")
        return data.partition(delimiter)[0][:size] + (
            delimiter if delimiter in data[:size] else b""
        )


def replay(frames):
    port = TracePort(frames)
    results = []
    sequence = 0
    for item in frames:
        command = item["command"]
        try:
            text = protocol.query(port, command)
            result = {"reply": text}
            if command == protocol.RUN:
                sample = protocol.parse_run(text)
                sequence += 1
                result["sample"] = {**sample, "seq": sequence, "ts": item["ts"]}
            elif command.startswith("PROG "):
                step = command.split()[2]
                result["program"] = protocol.program_reply(0 if step == "NAME" else int(step), text)
        except protocol.InvalidReply as exc:
            result = {"error": str(exc)}
        except OSError:
            result = {"error": "link_lost"}
        results.append({"command": command, "ts": item["ts"], **result})
    return results
