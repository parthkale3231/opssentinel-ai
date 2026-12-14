import os
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.db.database import init_db
from app.db import incident_repository, diagnosis_repository


@pytest.fixture
def test_db(tmp_path):
    db_file = str(tmp_path / "test_api_remediation.db")
    init_db(db_file)
    with patch.dict(os.environ, {"INCIDENTS_DB_PATH": db_file}):
        yield db_file


@pytest.fixture
def client(test_db):
    with patch("app.db.database.get_db_path", return_value=test_db):
        with TestClient(app) as tc:
            yield tc


def test_remediation_api_lifecycle(client, test_db):
    # 1. Create a simulated ImagePullBackOff incident
    inc = incident_repository.create_incident(
        fingerprint="fp-test-imagepull",
        title="ImagePullBackOff on simulation-workload",
        description="Back-off pulling image opssentinel-registry.invalid/demo:v1",
        severity="high",
        namespace="opssentinel-lab",
        resource_type="Deployment",
        resource_name="simulation-workload",
        rule_type="container_image_pull_backoff",
        evidence={
            "container": "workload",
            "image": "opssentinel-registry.invalid/demo:v1",
        },
        custom_path=test_db,
    )

    # 2. Save root cause diagnosis
    diagnosis_repository.save_diagnosis(
        incident_id=inc["id"],
        probable_root_cause="Invalid container registry hostname",
        evidence_summary=["DNS lookup failed"],
        impact_and_risk="Pod fails to start",
        investigation_steps=["Check image", "Verify registry"],
        recommended_remediation=["Patch deployment image to `docker.io/curlimages/curl:8.8.0`"],
        confidence_score=92,
        provider="deterministic_rules",
        custom_path=test_db,
    )

    # 3. Request Remediation Plan
    resp = client.post(f"/api/v1/remediations/plan/{inc['id']}")
    print("RESPONSE BODY:", resp.status_code, resp.text)
    assert resp.status_code == 201
    plan = resp.json()
    plan_id = plan["id"]
    assert plan["incident_id"] == inc["id"]
    assert plan["action_type"] == "patch_image"
    assert plan["risk_level"] == "high"
    assert plan["requires_approval"] is True
    assert plan["status"] == "pending_approval"
    assert plan["action_payload"]["target_image"] == "docker.io/curlimages/curl:8.8.0"

    # 4. List Plans
    resp = client.get("/api/v1/remediations/plans")
    assert resp.status_code == 200
    plans_list = resp.json()
    assert plans_list["total"] >= 1
    assert any(p["id"] == plan_id for p in plans_list["items"])

    # 5. Get Specific Plan
    resp = client.get(f"/api/v1/remediations/plans/{plan_id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == plan_id

    # 6. Approve Plan
    resp = client.post(
        f"/api/v1/remediations/plans/{plan_id}/approve",
        json={"operator_name": "sre-alice", "comment": "Approved after reviewing image tag"},
    )
    assert resp.status_code == 200
    approved_plan = resp.json()
    assert approved_plan["status"] == "approved"
    assert approved_plan["approved_by"] == "sre-alice"

    # 7. Execute Plan in Dry-Run Mode
    resp = client.post(f"/api/v1/remediations/plans/{plan_id}/execute?dry_run=true&operator_name=sre-alice")
    assert resp.status_code == 200
    executed_plan = resp.json()
    assert executed_plan["status"] == "succeeded"
    assert "[DRY-RUN]" in executed_plan["execution_output"]

    # 8. Check Audit Trail
    resp = client.get(f"/api/v1/remediations/audit-logs?plan_id={plan_id}")
    assert resp.status_code == 200
    logs = resp.json()["items"]
    assert len(logs) >= 3
    event_types = [log["event_type"] for log in logs]
    assert "plan_created" in event_types
    assert "plan_approved" in event_types
    assert "execution_started" in event_types


def test_reject_plan_api(client, test_db):
    inc = incident_repository.create_incident(
        fingerprint="fp-test-reject",
        title="High CPU on database",
        description="CPU utilization > 90%",
        severity="high",
        namespace="default",
        resource_type="Deployment",
        resource_name="db",
        rule_type="deployment_unavailable",
        evidence={},
        custom_path=test_db,
    )

    resp = client.post(f"/api/v1/remediations/plan/{inc['id']}")
    print("RESPONSE BODY:", resp.status_code, resp.text)
    assert resp.status_code == 201
    plan_id = resp.json()["id"]

    resp = client.post(
        f"/api/v1/remediations/plans/{plan_id}/reject",
        json={"operator_name": "lead-sre", "reason": "Requires maintenance window"},
    )
    assert resp.status_code == 200
    rejected = resp.json()
    assert rejected["status"] == "rejected"
    assert rejected["rejected_by"] == "lead-sre"
