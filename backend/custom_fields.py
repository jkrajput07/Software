from datetime import date
from math import isfinite
from typing import Literal
from urllib.parse import urlsplit
from uuid import UUID
from pydantic import BaseModel,Field,JsonValue,model_validator


class CustomField(BaseModel):
    label:str=Field(min_length=1,max_length=100)
    kind:Literal["text","multiline","number","date","boolean","url","dropdown","multi-select","entity","file"]
    options:list[str]=Field(default_factory=list,max_length=100)
    value:JsonValue=None

    @model_validator(mode="after")
    def validate_value(self):
        v=self.value
        if len(set(self.options))!=len(self.options) or any(not o.strip() or len(o)>150 for o in self.options):
            raise ValueError("Invalid field options")
        if self.kind in ("dropdown","multi-select") and not self.options:
            raise ValueError("Choices are required")
        if v is None:
            return self
        valid=True
        if self.kind=="number":
            valid=type(v) in (int,float) and isfinite(v)
        elif self.kind=="boolean":
            valid=isinstance(v,bool)
        elif self.kind=="multi-select":
            valid=isinstance(v,list) and all(isinstance(x,str) and x in self.options for x in v)
        elif not isinstance(v,str) or len(v)>8192:
            valid=False
        elif self.kind=="date":
            date.fromisoformat(v)
        elif self.kind=="url":
            url=urlsplit(v)
            valid=url.scheme in ("https","http") and bool(url.hostname) and not url.username and not url.password
        elif self.kind=="dropdown":
            valid=v in self.options
        elif self.kind in ("entity","file"):
            UUID(v)
        if not valid:
            raise ValueError("Value does not match the custom field type")
        return self
