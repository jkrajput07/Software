import pytest
from pydantic import ValidationError

from backend.assets import validate_details
from backend.projects import Project


def test_project_category_specific_validation_accepts_valid_details():
    project = Project(
        code="AIML-1",
        name="Vision Classifier",
        category="AI/ML",
        details={
            "Production URL": "https://example.test/app",
            "Documentation URL": "http://127.0.0.1:8080/docs",
            "Start date": "2026-01-15",
            "Deadline": "2026-12-31",
            "Currency": "INR",
            "Cost": "1499.50",
            "Total records": "10000",
            "Completed records": 9500,
            "Precision": "0.94",
            "Recall": 0.91,
            "F1": "0.925",
            "mAP": "0.89",
            "Accuracy": "95.5%",
            "Progress": "80%",
        },
    )
    assert project.details["Currency"] == "INR"


@pytest.mark.parametrize(
    "field,value",
    [
        ("Production URL", "javascript:alert(1)"),
        ("Documentation URL", "https://user:pass@example.test/docs"),
        ("Start date", "15-01-2026"),
        ("Deadline", "not-a-date"),
        ("Currency", "usd"),
        ("Cost", "-10.00"),
        ("Total records", "-5"),
        ("Completed records", "12.5"),
        ("Precision", "-0.1"),
        ("Accuracy", "high"),
    ],
)
def test_project_category_specific_validation_rejects_invalid_details(field, value):
    with pytest.raises(ValidationError):
        Project(code="BAD-1", name="Invalid project", details={field: value})


def test_asset_details_validation_accepts_valid_values():
    validate_details(
        {
            "release_date": "2026-05-01",
            "port": "5432",
            "currency": "USD",
            "cost": "49.99",
            "url": "https://example.test",
            "documentation": "https://docs.example.test",
            "address": "ops@example.test",
            "server_ip": "127.0.0.1",
        }
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("expiry", "2026/05/01"),
        ("port", "70000"),
        ("port", "0"),
        ("currency", "US"),
        ("cost", "-5"),
        ("url", "ftp://example.test"),
        ("documentation", "https://user:secret@example.test"),
        ("address", "not-an-email"),
        ("server_ip", "999.999.999.999"),
    ],
)
def test_asset_details_validation_rejects_invalid_values(field, value):
    with pytest.raises(ValueError):
        validate_details({field: value})
