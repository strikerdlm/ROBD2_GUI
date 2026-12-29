"""Wire formats for the loopback recorder. No serial commands in user metadata."""

from datetime import date as Date
from time import time_ns
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, model_validator

from .protocol import PLAN_LIMIT


class Body(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid", allow_inf_nan=False)


class Port(Body):
    port: str = Field(min_length=1, max_length=256)


class Link(Body):
    link: str = Field(min_length=1, max_length=32)


class Diagnostic(Link):
    command: str = Field(min_length=1, max_length=32)


class Program(Link):
    slot: StrictInt = Field(ge=1, le=20)
    step: StrictInt = Field(ge=0, le=98)


TimeUnit = Literal["min", "s"]
ProgramMode = Literal["unknown", "HRT", "FSHT", "OSFT"]
Epoch = Annotated[StrictInt, Field(gt=0, le=8_640_000_000_000_000)]


class Units(Body):
    hold: TimeUnit
    rate: TimeUnit


class Scan(Program):
    # Step 0 starts a fresh read. A later row must belong to that same read.
    id: str | None = Field(default=None, pattern="^[0-9a-f]{32}$")


class Evidence(Link):
    id: str = Field(pattern="^[0-9a-f]{32}$")
    panel: Units
    wire: Units
    mode: ProgramMode
    reference: str = Field(min_length=1, max_length=80)
    confirmed: Literal[True]


class Step(Body):
    mode: Literal["HLD", "CHG"]
    altitude: float = Field(ge=0, le=PLAN_LIMIT, strict=True)
    cue: Literal['baseline', 'task', 'call', 'observe', 'review'] | None = None
    value: float = Field(gt=0, le=60000, strict=True)


class Plan(Body):
    name: str = Field(min_length=1, max_length=11)
    slot: StrictInt = Field(ge=1, le=20)
    units: TimeUnit
    rateUnits: TimeUnit | None = None
    display: Units | None = None
    title: str | None = Field(default=None, max_length=80)
    mode: ProgramMode | None = None
    revisionNo: StrictInt | None = Field(default=None, ge=1, le=1_000_000_000)
    example: StrictBool = False
    steps: list[Step] = Field(min_length=1, max_length=98)

    @model_validator(mode="after")
    def physical_bounds(self):
        for step in self.steps:
            if step.mode == "HLD":
                if step.value * (60 if self.units == "min" else 1) > 3600:
                    raise ValueError("invalid_program")
            elif step.value * (60 if (self.rateUnits or self.units) == "s" else 1) > 60000:
                raise ValueError("invalid_program")
        return self


class Conditions(Body):
    protocol: str = Field(max_length=80)
    task: str = Field(max_length=80)
    workload: str = Field(max_length=80)
    baseline: str = Field(max_length=180)
    observer: str = Field(max_length=40)
    prerequisites: StrictBool
    pilotTest: StrictBool
    elevation: float | None = Field(ge=-500, le=9000, strict=True)
    pressure: float | None = Field(ge=250, le=1100, strict=True)
    pressureSource: str = Field(max_length=80)
    pressureAt: Epoch | None

    @model_validator(mode="after")
    def measurement_provenance(self):
        if self.prerequisites and not self.observer:
            raise ValueError("invalid_request")
        if self.pressure is not None:
            if not self.pressureSource or not self.pressureAt or self.pressureAt > time_ns() // 1_000_000 + 60_000:
                raise ValueError("invalid_request")
        elif self.pressureAt is not None or self.pressureSource:
            raise ValueError("invalid_request")
        return self


class Reflection(Body):
    learner: str = Field(max_length=800)
    observed: str = Field(max_length=800)
    decision: str = Field(max_length=500)
    rehearse: str = Field(max_length=500)
    recovery: str = Field(max_length=800)
    followUp: str = Field(max_length=500)
    reviewer: str = Field(max_length=40)
    symptoms: list[Annotated[str, Field(min_length=1, max_length=80)]] = Field(max_length=20)


class Trial(Body):
    target: Literal["left", "right"]
    response: Literal["left", "right"] | None
    ms: StrictInt | None = Field(ge=0, le=2500)

    @model_validator(mode="after")
    def valid_response(self):
        if (self.response is None) != (self.ms is None):
            raise ValueError("invalid_request")
        return self


class TaskRun(Body):
    phase: Literal["baseline", "followup"]
    version: Literal["arrows-1"]
    started: Epoch
    ended: Epoch
    input: Literal["keys", "pointer", "mixed", "none"]
    trials: list[Trial] = Field(min_length=12, max_length=12)

    @model_validator(mode="after")
    def valid_run(self):
        # A blank precedes every trial. Leave headroom for clock granularity.
        minimum = sum((t.ms if t.ms is not None else 2500) + 300 for t in self.trials)
        if (not minimum <= self.ended - self.started <= 120_000
                or sum(item.target == "left" for item in self.trials) != 6
                or (self.input == "none") != all(item.response is None for item in self.trials)):
            raise ValueError("invalid_request")
        return self


class SensorBinding(Body):
    stream: StrictInt = Field(ge=0, le=3)
    channel: StrictInt = Field(ge=0, le=63)
    role: Literal["etco2", "respiration", "station"]
    unit: Literal["mmHg", "kPa", "bpm", "hPa"]


class Study(Body):
    study: str = Field(default="", max_length=64)
    subject: str = Field(default="", max_length=48)
    tags: str = Field(default="", max_length=160)


class Review(Study):
    revision: StrictInt = Field(ge=0)
    notes: str = Field(max_length=6000)
    plan: Plan | None = None
    reflection: Reflection | None = None


class Session(Link):
    name: str = Field(min_length=1, max_length=80)
    metadata: Study = Field(default_factory=Study)
    selectedPlan: Plan | None = None
    readId: str | None = Field(default=None, pattern="^[0-9a-f]{32}$")
    conditions: Conditions | None = None
    sensors: list[SensorBinding] = Field(default_factory=list, max_length=4)
    streams: list[Annotated[str, Field(pattern="^[0-9a-f]{32}$")]] = Field(default_factory=list, max_length=4)
    consent: bool = False

    @model_validator(mode="after")
    def validate_streams(self):
        if self.streams and not self.consent:
            raise ValueError("consent")
        if self.selectedPlan and self.selectedPlan.example:
            raise ValueError("invalid_program")
        if (len({s.stream for s in self.sensors}) != len(self.sensors)
                or any(s.stream >= len(self.streams) for s in self.sensors)):
            raise ValueError("invalid_request")
        return self


class Marker(Body):
    label: str = Field(min_length=1, max_length=120)
    kind: Literal["live", "cue", "response", "observation", "equipment", "recognition",
                  "prompt", "prompted", "action", "verified", "recovery", "baseline",
                  "override", "signal"] = "live"
    pressedAt: Epoch | None = None


class Annotation(Body):
    label: str = Field(min_length=1, max_length=120)
    seq: StrictInt = Field(gt=0, le=2**63-1)


class Reference(Body):
    ts: StrictInt = Field(gt=0)
    voltage: float
    o2: float = Field(ge=0, le=100)


class References(Body):
    air: Reference | None = None
    oxygen: Reference | None = None


class Service(Body):
    equipment: str = Field(min_length=1, max_length=60)
    date: Date
    action: Literal["inspection", "calibration", "service", "sensor"]
    note: str = Field(min_length=1, max_length=1000)
    due: Date | None = None
    readings: References | None = None

    @model_validator(mode="after")
    def validate_date(self):
        if self.due and self.due < self.date:
            raise ValueError("invalid_date")
        return self


class Backup(Body):
    id: str = Field(pattern="^[0-9]{19}$")


class Frame(Body):
    ts: StrictInt = Field(ge=0, le=8_640_000_000_000_000)
    command: str = Field(min_length=1, max_length=32)
    responseHex: str = Field(max_length=512, pattern="^(?:[a-fA-F0-9]{2})*$")


class Trace(Body):
    frames: list[Frame] = Field(min_length=1, max_length=1000)


class OptIn(Body):
    consent: Literal[True]


class Language(Body):
    language: Literal["en", "es"]
