from unittest.mock import MagicMock, patch
import pytest
from fastapi.testclient import TestClient
from app.main import app
import app.services.prometheus as prom_service

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_prometheus_cache():
    prom_service._last_health_check_time = 0.0
    prom_service._last_health_result = None
    yield
    prom_service._last_health_check_time = 0.0
    prom_service._last_health_result = None


def _make_mock_client(get_side_effect=None, get_return_value=None):
    mock = MagicMock()
    if get_side_effect:
        mock.get.side_effect = get_side_effect
    elif get_return_value:
        mock.get.return_value = get_return_value
    mock.__enter__.return_value = mock
    return mock


def test_metrics_health_unreachable():
    mock_client = _make_mock_client(get_side_effect=Exception("Connection refused"))
    with patch("app.services.prometheus._get_client", return_value=mock_client):
        response = client.get("/api/v1/metrics/health")
        assert response.status_code == 200
        data = response.json()
        assert data["connected"] is False
        assert "error" in data


def test_metrics_overview_unreachable():
    mock_client = _make_mock_client(get_side_effect=Exception("Connection refused"))
    with patch("app.services.prometheus._get_client", return_value=mock_client):
        response = client.get("/api/v1/metrics/overview")
        assert response.status_code == 200
        data = response.json()
        assert data["available"] is False
        assert data["cpu_percent"] is None
        assert data["memory_percent"] is None


def test_pod_metrics_unreachable():
    mock_client = _make_mock_client(get_side_effect=Exception("Connection refused"))
    with patch("app.services.prometheus._get_client", return_value=mock_client):
        response = client.get("/api/v1/metrics/pods")
        assert response.status_code == 200
        data = response.json()
        assert data["available"] is False
        assert data["items"] == []


def test_historical_metrics_unreachable():
    mock_client = _make_mock_client(get_side_effect=Exception("Connection refused"))
    with patch("app.services.prometheus._get_client", return_value=mock_client):
        response = client.get("/api/v1/metrics/history?range=1h")
        assert response.status_code == 200
        data = response.json()
        assert data["available"] is False
        assert data["range"] == "1h"
        assert data["series"] == []


def test_metrics_overview_success():
    def mock_get(url, *args, **kwargs):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        if url == "/-/healthy":
            mock_resp.json.return_value = {}
            return mock_resp
        elif url == "/api/v1/query":
            query = kwargs.get("params", {}).get("query", "")
            if "node_cpu_seconds_total" in query:
                mock_resp.json.return_value = {
                    "status": "success",
                    "data": {"result": [{"value": [1700000000, "24.5"]}]},
                }
            else:
                mock_resp.json.return_value = {
                    "status": "success",
                    "data": {"result": [{"value": [1700000000, "58.2"]}]},
                }
            return mock_resp
        return mock_resp

    mock_client = _make_mock_client(get_side_effect=mock_get)
    with patch("app.services.prometheus._get_client", return_value=mock_client):
        response = client.get("/api/v1/metrics/overview")
        assert response.status_code == 200
        data = response.json()
        assert data["available"] is True
        assert data["cpu_percent"] == 24.5
        assert data["memory_percent"] == 58.2


def test_historical_metrics_success():
    def mock_get(url, *args, **kwargs):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        if url == "/-/healthy":
            return mock_resp
        elif url == "/api/v1/query_range":
            query = kwargs.get("params", {}).get("query", "")
            val = "35.0" if "node_cpu_seconds_total" in query else "60.0"
            mock_resp.json.return_value = {
                "status": "success",
                "data": {
                    "result": [
                        {
                            "values": [
                                [1700000000, val],
                                [1700000060, val],
                            ]
                        }
                    ]
                },
            }
            return mock_resp
        return mock_resp

    mock_client = _make_mock_client(get_side_effect=mock_get)
    with patch("app.services.prometheus._get_client", return_value=mock_client):
        response = client.get("/api/v1/metrics/history?range=1h")
        assert response.status_code == 200
        data = response.json()
        assert data["available"] is True
        assert len(data["series"]) == 2
        assert "time" in data["series"][0]
        assert data["series"][0]["cpu"] == 35.0
        assert data["series"][0]["memory"] == 60.0


def test_prometheus_exporter_metrics_endpoint():
    response = client.get("/metrics")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    assert "opssentinel_http_requests_total" in response.text

