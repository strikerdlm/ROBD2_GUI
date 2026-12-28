"""Wire formats for the loopback recorder. No serial commands in user metadata."""

from datetime import date as Date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator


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


class Step(Body):
    mode: Literal["HLD", "CHG"]
    altitude: float = Field(ge=0, le=34000)
    value: float = Field(gt=0, le=60000)


class Plan(Body):
    name: str = Field(min_length=1, max_length=11)
    slot: StrictInt = Field(ge=1, le=20)
    units: Literal["min", "s"]
    steps: list[Step] = Field(min_length=1, max_length=98)


class Study(Body):
    study: str = Field(default="", max_length=64)
    subject: str = Field(default="", max_length=48)
    tags: str = Field(default="", max_length=160)


class Review(Study):
    revision: StrictInt = Field(ge=0)
    notes: str = Field(max_length=6000)
    plan: Plan | None = None


class Session(Link):
    name: str = Field(min_length=1, max_length=80)
    metadata: Study = Field(default_factory=Study)
    streams: list[Annotated[str, Field(pattern="^[0-9a-f]{32}$")]] = Field(default_factory=list, max_length=4)
    consent: bool = False

    @model_validator(mode="after")
    def validate_streams(self):
        if self.streams and not self.consent:
            raise ValueError("consent")
        return self


class Marker(Body):
    label: str = Field(min_length=1, max_length=120)
    kind: Literal["live", "cue", "response", "observation", "equipment"] = "live"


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
