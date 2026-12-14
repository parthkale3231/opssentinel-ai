import os
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.db.database import init_db
from app.db import incident_repository
from app.services import incident_detector, incident_service


@pytest.fixture
def test_db(tmp_path):
    db_file = str(tmp_path / "test_incidents.db")
    init_db(db_file)
    with patch.dict(os.environ, {"INCIDENTS_DB_PATH": db_file}):
        yield db_file


@pytest.fixture
def client(test_db):
    with patch("app.db.database.get_db_path", return_value=test_db):
        with TestClient(app) as tc:
            yield tc


def test_detect_node_not_ready():
    nodes = [
        {"name": "node-1", "ready": True},
        {"name": "node-2", "ready": False, "roles": ["worker"]},
    ]
    incidents = incident_detector.detect_node_incidents(nodes)
    assert len(incidents) == 1
    assert incidents[0]["resource_name"] == "node-2"
    assert incidents[0]["severity"] == "critical"
    assert incidents[0]["rule_type"] == "node_not_ready"


def test_detect_pod_crash_loop():
    pods = [
        {
            "name": "api-gateway-123",
            "namespace": "prod",
            "phase": "Running",
            "restarts": 15,
            "containers": [
                {
                    "name": "gateway",
                    "ready": False,
                    "restarts": 15,
                    "state": "waiting",
                    "reason": "CrashLoopBackOff",
                    "message": "back-off 5m restarting failed container",
                }
            ],
        }
    ]
    incidents = incident_detector.detect_pod_incidents(pods)
    assert len(incidents) == 1
    assert incidents[0]["severity"] == "critical"
    assert incidents[0]["rule_type"] == "container_crashloopbackoff"
    assert incidents[0]["resource_name"] == "api-gateway-123"


def test_detect_pod_image_pull_backoff():
    pods = [
        {
            "name": "worker-456",
            "namespace": "default",
            "phase": "Pending",
            "restarts": 0,
            "containers": [
                {
                    "name": "worker",
                    "ready": False,
                    "restarts": 0,
                    "state": "waiting",
                    "reason": "ImagePullBackOff",
                    "message": "Failed to pull image my-repo/image:v1",
                }
            ],
        }
    ]
    incidents = incident_detector.detect_pod_incidents(pods)
    assert len(incidents) == 1
    assert incidents[0]["severity"] == "high"
    assert incidents[0]["rule_type"] == "container_image_pull_backoff"


def test_detect_pod_stuck_pending():
    ten_mins_ago = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    just_now = datetime.now(timezone.utc).isoformat()

    pods = [
        {
            "name": "pending-long",
            "namespace": "default",
            "phase": "Pending",
            "created_at": ten_mins_ago,
            "containers": [],
        },
        {
            "name": "pending-fresh",
            "namespace": "default",
            "phase": "Pending",
            "created_at": just_now,
            "containers": [],
        },
    ]

    incidents = incident_detector.detect_pod_incidents(pods, pending_threshold_seconds=300)
    assert len(incidents) == 1
    assert incidents[0]["resource_name"] == "pending-long"
    assert incidents[0]["rule_type"] == "pod_pending_timeout"


def test_detect_pod_failed():
    pods = [
        {
            "name": "job-runner-failed",
            "namespace": "batch",
            "phase": "Failed",
            "containers": [],
        }
    ]
    incidents = incident_detector.detect_pod_incidents(pods)
    assert len(incidents) == 1
    assert incidents[0]["severity"] == "critical"
    assert incidents[0]["rule_type"] == "pod_failed"


def test_detect_repeated_restarts():
    pods = [
        {
            "name": "stable-service",
            "namespace": "prod",
            "phase": "Running",
            "containers": [
                {
                    "name": "app",
                    "ready": True,
                    "restarts": 12,
                    "state": "running",
                    "reason": None,
                }
            ],
        }
    ]
    incidents = incident_detector.detect_pod_incidents(pods, restart_threshold=5)
    assert len(incidents) == 1
    assert incidents[0]["rule_type"] == "container_high_restarts"
    assert incidents[0]["severity"] == "medium"


def test_detect_warning_events():
    events = [
        {
            "reason": "FailedScheduling",
            "message": "0/1 nodes are available: 1 Insufficient cpu.",
            "type": "Warning",
            "count": 4,
            "namespace": "default",
            "involved_object": {
                "kind": "Pod",
                "name": "heavy-pod",
                "namespace": "default",
            },
        }
    ]
    incidents = incident_detector.detect_warning_event_incidents(events)
    assert len(incidents) == 1
    assert incidents[0]["rule_type"] == "event_failedscheduling"
    assert incidents[0]["severity"] == "high"


def test_incident_deduplication(test_db):
    mock_nodes = []
    mock_pods = [
        {
            "name": "broken-pod",
            "namespace": "default",
            "phase": "Running",
            "containers": [
                {
                    "name": "c1",
                    "ready": False,
                    "restarts": 5,
                    "state": "waiting",
                    "reason": "CrashLoopBackOff",
                }
            ],
        }
    ]
    mock_events = []

    with patch("app.services.kubernetes.list_nodes", return_value=mock_nodes), \
         patch("app.services.kubernetes.list_pods", return_value=mock_pods), \
         patch("app.services.kubernetes.list_warning_events", return_value=mock_events):

        # First scan: creates 1 new incident
        res1 = incident_service.run_incident_scan(custom_db_path=test_db)
        assert res1["new_incidents"] == 1
        assert res1["updated_incidents"] == 0
        inc_id = res1["items"][0]["id"]

        # Second scan: updates existing incident, no duplicate
        res2 = incident_service.run_incident_scan(custom_db_path=test_db)
        assert res2["new_incidents"] == 0
        assert res2["updated_incidents"] == 1
        assert res2["items"][0]["id"] == inc_id
        assert res2["items"][0]["occurrence_count"] == 2

        # Check list only returns 1 total incident
        total, items = incident_service.list_incidents(custom_db_path=test_db)
        assert total == 1


def test_incident_lifecycle(test_db):
    # Create incident
    inc = incident_repository.create_incident(
        fingerprint="fp-test-123",
        title="Test Incident",
        description="Testing lifecycle",
        severity="high",
        resource_type="pod",
        resource_name="test-pod",
        rule_type="test_rule",
        evidence={"sample": "data"},
        namespace="default",
        custom_path=test_db,
    )
    inc_id = inc["id"]
    assert inc["status"] == "open"
    assert inc["acknowledged_at"] is None

    # Acknowledge
    ack = incident_repository.update_incident_status(inc_id, "acknowledged", custom_path=test_db)
    assert ack["status"] == "acknowledged"
    assert ack["acknowledged_at"] is not None

    # Resolve
    res = incident_repository.update_incident_status(inc_id, "resolved", custom_path=test_db)
    assert res["status"] == "resolved"
    assert res["resolved_at"] is not None


def test_api_endpoints(client, test_db):
    mock_nodes = []
    mock_pods = [
        {
            "name": "demo-crash",
            "namespace": "test-ns",
            "phase": "Running",
            "containers": [
                {
                    "name": "app",
                    "ready": False,
                    "restarts": 10,
                    "state": "waiting",
                    "reason": "CrashLoopBackOff",
                }
            ],
        }
    ]
    mock_events = []

    with patch("app.services.kubernetes.list_nodes", return_value=mock_nodes), \
         patch("app.services.kubernetes.list_pods", return_value=mock_pods), \
         patch("app.services.kubernetes.list_warning_events", return_value=mock_events):

        # 1. Trigger scan via API
        resp = client.post("/api/v1/incidents/scan")
        assert resp.status_code == 200
        scan_data = resp.json()
        assert scan_data["new_incidents"] == 1
        inc_id = scan_data["items"][0]["id"]

        # 2. Get list of incidents
        list_resp = client.get("/api/v1/incidents")
        assert list_resp.status_code == 200
        assert list_resp.json()["total"] == 1

        # 3. Filter by status
        open_resp = client.get("/api/v1/incidents?status=open")
        assert open_resp.status_code == 200
        assert len(open_resp.json()["items"]) == 1

        res_resp = client.get("/api/v1/incidents?status=resolved")
        assert res_resp.status_code == 200
        assert len(res_resp.json()["items"]) == 0

        # 4. Get by ID
        detail_resp = client.get(f"/api/v1/incidents/{inc_id}")
        assert detail_resp.status_code == 200
        assert detail_resp.json()["id"] == inc_id

        # 5. Acknowledge
        ack_resp = client.post(f"/api/v1/incidents/{inc_id}/acknowledge")
        assert ack_resp.status_code == 200
        assert ack_resp.json()["status"] == "acknowledged"

        # 6. Resolve
        resolve_resp = client.post(f"/api/v1/incidents/{inc_id}/resolve")
        assert resolve_resp.status_code == 200
        assert resolve_resp.json()["status"] == "resolved"

        # 7. Non-existent returns 404
        bad_resp = client.get("/api/v1/incidents/inc-nonexistent")
        assert bad_resp.status_code == 404
