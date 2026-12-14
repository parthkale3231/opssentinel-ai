from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "OpsSentinel AI API"
    api_prefix: str = "/api/v1"
    kubernetes_context: str = "kind-kind-kubemind"
    prometheus_url: str = "http://127.0.0.1:9090"
    prometheus_timeout_seconds: float = 8.0
    incidents_db_path: str = "opssentinel_incidents.db"
    incident_pending_threshold_seconds: int = 300
    incident_restart_threshold: int = 5
    ai_provider: str = "deterministic"
    ai_api_key: str | None = None
    gemini_api_key: str | None = None
    ai_model: str = "gemini-3.5-flash-lite"
    ai_timeout_seconds: float = 30.0
    autonomous_remediation_enabled: bool = False
    autonomous_emergency_kill_switch: bool = False
    max_autonomous_actions_per_hour: int = 5
    remediation_service_account: str = "remediation-controller"
    remediation_kube_context: str | None = None
    remediation_kubeconfig_path: str | None = None
    remediation_token_path: str | None = None
    remediation_token: str | None = None

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
