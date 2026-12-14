import datetime
import time
from typing import Any

import httpx

from app.core.config import settings


_client: httpx.Client | None = None
_last_health_check_time: float = 0.0
_last_health_result: dict[str, Any] | None = None


def _get_client() -> httpx.Client:
    global _client
    if _client is None or _client.is_closed:
        base_url = settings.prometheus_url.rstrip("/").replace("localhost", "127.0.0.1")
        _client = httpx.Client(
            base_url=base_url,
            timeout=settings.prometheus_timeout_seconds,
            limits=httpx.Limits(max_keepalive_connections=20, max_connections=50),
        )
    return _client


def check_prometheus_health() -> dict[str, Any]:
    global _last_health_check_time, _last_health_result
    now = time.time()
    if _last_health_result is not None and (now - _last_health_check_time) < 5.0:
        return _last_health_result

    try:
        client = _get_client()
        resp = client.get("/-/healthy")
        if resp.status_code == 200:
            res = {
                "connected": True,
                "url": settings.prometheus_url,
                "status": "healthy",
            }
        else:
            res = {
                "connected": False,
                "url": settings.prometheus_url,
                "status": f"HTTP {resp.status_code}",
            }
    except Exception as exc:
        res = {
            "connected": False,
            "url": settings.prometheus_url,
            "error": str(exc),
        }
    _last_health_check_time = now
    _last_health_result = res
    return res


def query_instant(query: str) -> dict[str, Any]:
    try:
        client = _get_client()
        resp = client.get("/api/v1/query", params={"query": query})
        if resp.status_code == 200:
            data = resp.json()
            if data.get("status") == "success":
                return {"success": True, "data": data.get("data", {})}
        return {
            "success": False,
            "error": f"Prometheus query failed: {resp.text[:200]}",
        }
    except Exception as exc:
        return {"success": False, "error": str(exc)}


def query_range(
    query: str, start: float, end: float, step: str
) -> dict[str, Any]:
    try:
        client = _get_client()
        resp = client.get(
            "/api/v1/query_range",
            params={
                "query": query,
                "start": start,
                "end": end,
                "step": step,
            },
        )
        if resp.status_code == 200:
            data = resp.json()
            if data.get("status") == "success":
                return {"success": True, "data": data.get("data", {})}
        return {
            "success": False,
            "error": f"Prometheus query_range failed: {resp.text[:200]}",
        }
    except Exception as exc:
        return {"success": False, "error": str(exc)}


def get_cluster_metrics_overview() -> dict[str, Any]:
    health = check_prometheus_health()
    if not health.get("connected"):
        return {
            "available": False,
            "url": settings.prometheus_url,
            "error": health.get("error") or health.get("status") or "Unreachable",
            "cpu_percent": None,
            "memory_percent": None,
        }

    # Query normalized cluster CPU (divides idle by total CPU rate to prevent VM clock-skew negatives)
    cpu_query = 'clamp((1 - (sum(rate(node_cpu_seconds_total{mode="idle"}[5m])) / sum(rate(node_cpu_seconds_total[5m])))) * 100, 0, 100)'
    cpu_res = query_instant(cpu_query)
    cpu_percent = None
    if cpu_res.get("success"):
        results = cpu_res.get("data", {}).get("result", [])
        if results and len(results) > 0:
            try:
                cpu_percent = max(0.0, min(100.0, round(float(results[0]["value"][1]), 1)))
            except (ValueError, IndexError, TypeError):
                pass

    # Query cluster Memory: (1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100
    mem_query = 'clamp((1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100, 0, 100)'
    mem_res = query_instant(mem_query)
    memory_percent = None
    if mem_res.get("success"):
        results = mem_res.get("data", {}).get("result", [])
        if results and len(results) > 0:
            try:
                memory_percent = max(0.0, min(100.0, round(float(results[0]["value"][1]), 1)))
            except (ValueError, IndexError, TypeError):
                pass

    return {
        "available": True,
        "url": settings.prometheus_url,
        "cpu_percent": cpu_percent,
        "memory_percent": memory_percent,
    }


def get_pod_metrics(namespace: str | None = None) -> dict[str, Any]:
    health = check_prometheus_health()
    if not health.get("connected"):
        return {
            "available": False,
            "url": settings.prometheus_url,
            "error": health.get("error") or health.get("status") or "Unreachable",
            "items": [],
        }

    ns_filter = f'namespace="{namespace}", ' if namespace else ""
    cpu_query = f'sum(rate(container_cpu_usage_seconds_total{{{ns_filter}container!="", pod!=""}}[5m])) by (namespace, pod)'
    mem_query = f'sum(container_memory_working_set_bytes{{{ns_filter}container!="", pod!=""}}) by (namespace, pod)'

    cpu_res = query_instant(cpu_query)
    mem_res = query_instant(mem_query)

    pods_map: dict[tuple[str, str], dict[str, Any]] = {}

    if cpu_res.get("success"):
        for item in cpu_res.get("data", {}).get("result", []):
            ns = item["metric"].get("namespace", "default")
            p = item["metric"].get("pod", "unknown")
            try:
                val = round(float(item["value"][1]), 4)
            except (ValueError, IndexError):
                val = 0.0
            pods_map.setdefault((ns, p), {"namespace": ns, "pod": p, "cpu_cores": 0.0, "memory_bytes": 0})["cpu_cores"] = val

    if mem_res.get("success"):
        for item in mem_res.get("data", {}).get("result", []):
            ns = item["metric"].get("namespace", "default")
            p = item["metric"].get("pod", "unknown")
            try:
                val = int(float(item["value"][1]))
            except (ValueError, IndexError):
                val = 0
            pods_map.setdefault((ns, p), {"namespace": ns, "pod": p, "cpu_cores": 0.0, "memory_bytes": 0})["memory_bytes"] = val

    return {
        "available": True,
        "url": settings.prometheus_url,
        "items": list(pods_map.values()),
    }


RANGE_CONFIGS = {
    "1h": {"seconds": 3600, "step": "60s", "format": "%H:%M"},
    "6h": {"seconds": 21600, "step": "300s", "format": "%H:%M"},
    "24h": {"seconds": 86400, "step": "900s", "format": "%H:%M"},
    "7d": {"seconds": 604800, "step": "7200s", "format": "%a"},
}


def get_historical_metrics(range_str: str = "24h") -> dict[str, Any]:
    health = check_prometheus_health()
    if not health.get("connected"):
        return {
            "available": False,
            "url": settings.prometheus_url,
            "error": health.get("error") or health.get("status") or "Unreachable",
            "range": range_str,
            "series": [],
        }

    config = RANGE_CONFIGS.get(range_str, RANGE_CONFIGS["24h"])
    now = time.time()
    start = now - config["seconds"]

    cpu_query = 'clamp((1 - (sum(rate(node_cpu_seconds_total{mode="idle"}[5m])) / sum(rate(node_cpu_seconds_total[5m])))) * 100, 0, 100)'
    mem_query = 'clamp((1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100, 0, 100)'

    cpu_res = query_range(cpu_query, start, now, config["step"])
    mem_res = query_range(mem_query, start, now, config["step"])

    time_points: dict[int, dict[str, Any]] = {}

    if cpu_res.get("success"):
        results = cpu_res.get("data", {}).get("result", [])
        if results:
            for ts, val in results[0].get("values", []):
                t_int = int(ts)
                label = datetime.datetime.fromtimestamp(t_int, tz=datetime.timezone.utc).strftime(config["format"])
                try:
                    cpu_v = max(0.0, min(100.0, round(float(val), 1)))
                except ValueError:
                    cpu_v = 0.0
                time_points.setdefault(t_int, {"time": label, "cpu": cpu_v, "memory": 0.0})["cpu"] = cpu_v

    if mem_res.get("success"):
        results = mem_res.get("data", {}).get("result", [])
        if results:
            for ts, val in results[0].get("values", []):
                t_int = int(ts)
                label = datetime.datetime.fromtimestamp(t_int, tz=datetime.timezone.utc).strftime(config["format"])
                try:
                    mem_v = max(0.0, min(100.0, round(float(val), 1)))
                except ValueError:
                    mem_v = 0.0
                time_points.setdefault(t_int, {"time": label, "cpu": 0.0, "memory": mem_v})["memory"] = mem_v

    sorted_series = [time_points[t] for t in sorted(time_points.keys())]

    return {
        "available": True,
        "url": settings.prometheus_url,
        "range": range_str,
        "series": sorted_series,
    }
