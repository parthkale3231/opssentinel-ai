import os
import sqlite3
from contextlib import contextmanager

from app.core.config import settings


def get_db_path(custom_path: str | None = None) -> str:
    return custom_path or os.getenv("INCIDENTS_DB_PATH", settings.incidents_db_path)


@contextmanager
def get_db_connection(custom_path: str | None = None):
    path = get_db_path(custom_path)
    conn = sqlite3.connect(path, timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(custom_path: str | None = None) -> None:
    path = get_db_path(custom_path)
    with sqlite3.connect(path, timeout=10.0) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS incidents (
                id TEXT PRIMARY KEY,
                fingerprint TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                severity TEXT NOT NULL,
                status TEXT NOT NULL,
                namespace TEXT,
                resource_type TEXT NOT NULL,
                resource_name TEXT NOT NULL,
                rule_type TEXT NOT NULL,
                evidence TEXT NOT NULL,
                first_seen_at TEXT NOT NULL,
                last_seen_at TEXT NOT NULL,
                acknowledged_at TEXT,
                resolved_at TEXT,
                occurrence_count INTEGER NOT NULL DEFAULT 1
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_incidents_fingerprint ON incidents(fingerprint)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_incidents_severity ON incidents(severity)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_incidents_namespace ON incidents(namespace)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_incidents_last_seen ON incidents(last_seen_at)")

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS diagnoses (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL UNIQUE,
                probable_root_cause TEXT NOT NULL,
                evidence_summary TEXT NOT NULL,
                impact_and_risk TEXT NOT NULL,
                investigation_steps TEXT NOT NULL,
                recommended_remediation TEXT NOT NULL,
                confidence_score INTEGER NOT NULL,
                provider TEXT NOT NULL,
                diagnosed_at TEXT NOT NULL
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_diagnoses_incident_id ON diagnoses(incident_id)")

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS remediation_plans (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                action_type TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                execution_mode TEXT NOT NULL,
                status TEXT NOT NULL,
                target_namespace TEXT NOT NULL,
                target_resource_type TEXT NOT NULL,
                target_resource_name TEXT NOT NULL,
                action_payload TEXT NOT NULL,
                safety_checks TEXT NOT NULL,
                requires_approval INTEGER NOT NULL DEFAULT 0,
                approved_by TEXT,
                approved_at TEXT,
                rejected_by TEXT,
                rejected_at TEXT,
                executed_at TEXT,
                completed_at TEXT,
                execution_output TEXT,
                verification_status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents (id)
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_remediation_incident_id ON remediation_plans(incident_id)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_remediation_status ON remediation_plans(status)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_remediation_created_at ON remediation_plans(created_at)")

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS remediation_audit_logs (
                id TEXT PRIMARY KEY,
                plan_id TEXT NOT NULL,
                incident_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                actor TEXT NOT NULL,
                details TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                FOREIGN KEY (plan_id) REFERENCES remediation_plans (id)
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_remediation_audit_plan ON remediation_audit_logs(plan_id)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_remediation_audit_incident ON remediation_audit_logs(incident_id)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_remediation_audit_timestamp ON remediation_audit_logs(timestamp)")

        conn.commit()
