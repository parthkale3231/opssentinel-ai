import os
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.db.database import init_db
from app.db import incident_repository, diagnosis_repository
from app.services import diagnosis_engine, diagnosis_service


@pytest.fixture
def test_db(tmp_path):
    db_file = str(tmp_path / "test_diagnosis.db")
    init_db(db_file)
    with patch.dict(os.environ, {"INCIDENTS_DB_PATH": db_file}):
        yield db_file


@pytest.fixture
def client(test_db):
    with patch("app.db.database.get_db_path", return_value=test_db):
        with TestClient(app) as tc:
            yield tc


def test_diagnose_create_container_config_error():
    incident = {
        "rule_type": "pod_pending_timeout",
        "severity": "high",
        "namespace": "default",
        "resource_type": "pod",
        "resource_name": "demostore-postgres-6fb7b47fdf-kkkjl",
        "description": "Pod stuck in Pending for 500m",
        "evidence": {
            "phase": "Pending",
            "containers": [
                {
                    "name": "postgres",
                    "state": "waiting",
                    "reason": "CreateContainerConfigError",
                    "message": 'secret "demostore-db-secret" not found',
                    "restarts": 0,
                }
            ],
        },
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert "Secret" in result.probable_root_cause
    assert "demostore-db-secret" in result.probable_root_cause
    assert result.confidence_score >= 90
    assert any("kubectl get secret" in step for step in result.investigation_steps)
    assert any("Create the missing Secret" in step for step in result.recommended_remediation)


def test_diagnose_crash_loop_backoff():
    incident = {
        "rule_type": "container_crashloopbackoff",
        "severity": "critical",
        "namespace": "ingress-nginx",
        "resource_type": "pod",
        "resource_name": "ingress-nginx-controller-123",
        "evidence": {
            "container": "controller",
            "reason": "CrashLoopBackOff",
            "restarts": 42,
            "exit_code": 1,
            "message": "back-off 5m restarting failed container",
        },
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert "application crash" in result.probable_root_cause.lower()
    assert result.confidence_score >= 85
    assert any("--previous" in step for step in result.investigation_steps)


def test_diagnose_image_pull_backoff():
    incident = {
        "rule_type": "container_image_pull_backoff",
        "severity": "high",
        "namespace": "prod",
        "resource_type": "pod",
        "resource_name": "payment-api-456",
        "evidence": {
            "container": "payment",
            "reason": "ImagePullBackOff",
            "message": "manifest unknown for image registry/payment:v2.9.9",
        },
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert "image" in result.probable_root_cause.lower()
    assert result.confidence_score >= 90
    assert any("imagePullSecrets" in step for step in result.recommended_remediation)


def test_diagnose_failed_scheduling():
    incident = {
        "rule_type": "event_failedscheduling",
        "severity": "high",
        "namespace": "default",
        "resource_type": "pod",
        "resource_name": "large-db-pod",
        "evidence": {
            "reason": "FailedScheduling",
            "message": "0/1 nodes are available: 1 Insufficient cpu.",
        },
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert "insufficient" in result.probable_root_cause.lower()
    assert result.confidence_score >= 85


def test_diagnose_failed_mount():
    incident = {
        "rule_type": "event_failedmount",
        "severity": "high",
        "namespace": "data",
        "resource_type": "pod",
        "resource_name": "redis-0",
        "evidence": {
            "reason": "FailedMount",
            "message": "Unable to attach or mount volumes: persistentvolumeclaim 'data-pvc' not found",
        },
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert "volume" in result.probable_root_cause.lower() or "persistentvolumeclaim" in result.probable_root_cause.lower()
    assert any("pvc" in step.lower() for step in result.investigation_steps)


def test_diagnose_node_not_ready():
    incident = {
        "rule_type": "node_not_ready",
        "severity": "critical",
        "resource_type": "node",
        "resource_name": "worker-node-1",
        "evidence": {"ready": False},
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert "kubelet" in result.probable_root_cause.lower() or "notready" in result.probable_root_cause.lower()
    assert result.confidence_score >= 80


def test_diagnose_unhealthy_probe():
    incident = {
        "rule_type": "event_unhealthy",
        "severity": "high",
        "namespace": "opssentinel-dev",
        "resource_type": "pod",
        "resource_name": "demostore-api-dzkx8",
        "evidence": {
            "reason": "Unhealthy",
            "message": "Readiness probe failed: Get http://10.244.0.14:8000/ready: context deadline exceeded",
        },
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert "probe" in result.probable_root_cause.lower()
    assert any("probe" in step.lower() for step in result.recommended_remediation)


def test_diagnose_missing_or_incomplete_evidence():
    incident = {
        "rule_type": "unknown_anomaly",
        "severity": "low",
        "resource_type": "service",
        "resource_name": "mystery-svc",
        "evidence": {},
    }
    result = diagnosis_engine.diagnose_with_rules(incident)
    assert result.probable_root_cause is not None
    assert result.confidence_score < 75
    assert len(result.investigation_steps) > 0


def test_llm_fallback_to_rules():
    incident = {
        "rule_type": "container_crashloopbackoff",
        "severity": "critical",
        "resource_type": "pod",
        "resource_name": "crashing-pod",
        "evidence": {"reason": "CrashLoopBackOff", "restarts": 10},
    }
    # When LLM provider fails or is unconfigured, run_diagnosis seamlessly returns rule diagnosis
    with patch("app.services.diagnosis_engine.diagnose_with_llm", return_value=None):
        result = diagnosis_engine.run_diagnosis(incident)
        assert result.provider == "deterministic_rules"
        assert "application crash" in result.probable_root_cause.lower()


def test_diagnosis_service_caching_and_refresh(test_db):
    inc = incident_repository.create_incident(
        fingerprint="fp-cache-test",
        title="Cache Test Pod Crashing",
        description="CrashLoop test",
        severity="critical",
        resource_type="pod",
        resource_name="pod-cache",
        rule_type="container_crashloopbackoff",
        evidence={"reason": "CrashLoopBackOff", "restarts": 5},
        custom_path=test_db,
    )
    inc_id = inc["id"]

    # Initial diagnose call
    diag1 = diagnosis_service.diagnose_incident(inc_id, refresh=False, custom_db_path=test_db)
    assert diag1 is not None
    assert diag1["incident_id"] == inc_id

    # Second call without refresh should return cached diagnosis
    diag2 = diagnosis_service.diagnose_incident(inc_id, refresh=False, custom_db_path=test_db)
    assert diag2["id"] == diag1["id"]
    assert diag2["diagnosed_at"] == diag1["diagnosed_at"]

    # Call with refresh=True updates the diagnosis
    diag3 = diagnosis_service.diagnose_incident(inc_id, refresh=True, custom_db_path=test_db)
    assert diag3["incident_id"] == inc_id


def test_api_diagnosis_endpoints(client, test_db):
    inc = incident_repository.create_incident(
        fingerprint="fp-api-diag",
        title="Config error pod",
        description="Pending due to secret",
        severity="high",
        resource_type="pod",
        resource_name="db-pod",
        rule_type="container_createcontainerconfigerror",
        evidence={"reason": "CreateContainerConfigError", "message": 'secret "db-secret" not found'},
        namespace="default",
        custom_path=test_db,
    )
    inc_id = inc["id"]

    # 1. GET before diagnosis -> 404 with helpful message
    get_before = client.get(f"/api/v1/incidents/{inc_id}/diagnosis")
    assert get_before.status_code == 404
    assert "has not been diagnosed yet" in get_before.json()["detail"]

    # 2. POST /diagnose -> 200
    diag_resp = client.post(f"/api/v1/incidents/{inc_id}/diagnose")
    assert diag_resp.status_code == 200
    diag_data = diag_resp.json()
    assert diag_data["incident_id"] == inc_id
    assert "Secret" in diag_data["probable_root_cause"]
    assert diag_data["confidence_score"] >= 90
    assert len(diag_data["investigation_steps"]) > 0

    # 3. GET after diagnosis -> 200
    get_after = client.get(f"/api/v1/incidents/{inc_id}/diagnosis")
    assert get_after.status_code == 200
    assert get_after.json()["id"] == diag_data["id"]

    # 4. POST with refresh=True -> 200
    refresh_resp = client.post(f"/api/v1/incidents/{inc_id}/diagnose?refresh=true")
    assert refresh_resp.status_code == 200

    # 5. Non-existent incident -> 404
    bad_resp = client.post("/api/v1/incidents/inc-fake/diagnose")
    assert bad_resp.status_code == 404


def test_gemini_diagnosis_with_api_key_override(client, test_db):
    diagnosis_engine.clear_runtime_ai_config()
    inc = incident_repository.create_incident(
        fingerprint="fp-gemini-diag",
        title="OOMKilled checkout worker",
        description="Container exited with code 137",
        severity="critical",
        resource_type="pod",
        resource_name="checkout-worker-9f",
        rule_type="container_oomkilled",
        evidence={"reason": "OOMKilled", "exit_code": 137, "restarts": 4},
        namespace="prod",
        custom_path=test_db,
    )
    inc_id = inc["id"]

    # Without any env/runtime/header API key, require_ai=true fails explicitly with 502
    with (
        patch.object(diagnosis_engine.settings, "gemini_api_key", None),
        patch.object(diagnosis_engine.settings, "ai_api_key", None),
    ):
        missing_resp = client.post(f"/api/v1/incidents/{inc_id}/diagnose?require_ai=true")
        assert missing_resp.status_code == 502

        mock_gemini_json = """```json
        {
          "probable_root_cause": "Likely caused by JVM heap exceeding the pod memory limit (exit code 137 OOMKilled).",
          "evidence_summary": ["Exit code 137 (SIGKILL from kernel OOM killer)", "4 container restarts"],
          "impact_and_risk": "Critical service disruption for checkout worker requests.",
          "investigation_steps": ["kubectl describe pod -n prod checkout-worker-9f", "kubectl top pod -n prod"],
          "recommended_remediation": ["Increase memory limits or tune JVM -Xmx below container limit."],
          "confidence_score": 93
        }
        ```"""

        with patch("app.services.diagnosis_engine._call_gemini_generate", return_value=mock_gemini_json):
            resp = client.post(
                f"/api/v1/incidents/{inc_id}/diagnose?refresh=true&require_ai=true",
                headers={"X-Gemini-Api-Key": "AIzaTestKey123456789", "X-Gemini-Model": "gemini-3.5-flash-lite"},
            )
            assert resp.status_code == 200
            body = resp.json()
            assert body["provider"] == "gemini:gemini-3.5-flash-lite"
            assert body["confidence_score"] == 93
            assert "OOMKilled" in body["probable_root_cause"]


def test_ai_config_endpoints_mask_key(client):
    diagnosis_engine.clear_runtime_ai_config()
    with (
        patch.object(diagnosis_engine.settings, "gemini_api_key", None),
        patch.object(diagnosis_engine.settings, "ai_api_key", None),
    ):
        with patch(
            "app.services.diagnosis_engine.verify_gemini_key",
            return_value={"verified": True, "model": "gemini-3.5-flash-lite", "display_name": "gemini-3.5-flash-lite"},
        ):
            save_resp = client.post(
                "/api/v1/ai/config",
                json={"api_key": "AIzaSySecretKey9876", "model": "gemini-3.5-flash-lite", "verify": True},
            )
            assert save_resp.status_code == 200
            saved = save_resp.json()
            assert saved["configured"] is True
            assert saved["masked_key"] == "AIza...9876"
            assert "SecretKey" not in str(saved)

        get_resp = client.get("/api/v1/ai/config")
        assert get_resp.status_code == 200
        assert get_resp.json()["configured"] is True

        del_resp = client.delete("/api/v1/ai/config")
        assert del_resp.status_code == 200
        assert del_resp.json()["configured"] is False
