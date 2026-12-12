#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env"
RUNTIME_DIR="/tmp/it004-sql-runtime"
ROOTFS_DIR="${RUNTIME_DIR}/rootfs"
EXT4_IMG="${RUNTIME_DIR}/mssql.ext4"
HOSTS_FILE="${RUNTIME_DIR}/hosts"
MOUNT_SCRIPT="${RUNTIME_DIR}/mount-ext4.sh"
RUN_SCRIPT="${RUNTIME_DIR}/run-sql.sh"
RUN_ENV_FILE="${RUNTIME_DIR}/sql.env"
PID_FILE="${RUNTIME_DIR}/sql.pid"
LOG_FILE="${RUNTIME_DIR}/sql.log"
UNIT_NAME="it004-sql-dev"
IMAGE_NAME="mcr.microsoft.com/azure-sql-edge:latest"

load_env() {
  if [[ -f "${ENV_FILE}" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "${ENV_FILE}"
    set +a
  fi
  SQL_HOST="${SQL_HOST:-127.0.0.1}"
  SQL_PORT="${SQL_PORT:-14331}"
  SQL_ADMIN_PASSWORD="${SQL_ADMIN_PASSWORD:-}"
}

has_systemd_user() {
  command -v systemd-run >/dev/null 2>&1 && systemctl --user is-system-running >/dev/null 2>&1
}

is_unit_active() {
  has_systemd_user && systemctl --user is-active --quiet "${UNIT_NAME}.service"
}

is_running() {
  if is_unit_active; then
    return 0
  fi
  if [[ -f "${PID_FILE}" ]]; then
    local pid
    pid="$(cat "${PID_FILE}")"
    if [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

probe_tds() {
  node -e '
const sql = require("mssql");
(async () => {
  const pool = await sql.connect({
    user: process.env.SQL_ADMIN_USER || "sa",
    password: process.env.SQL_ADMIN_PASSWORD,
    server: process.env.SQL_HOST || "127.0.0.1",
    port: Number(process.env.SQL_PORT || 14331),
    connectionTimeout: 3000,
    requestTimeout: 3000,
    options: { encrypt: false, trustServerCertificate: true }
  });
  const res = await pool.request().query("SELECT SERVERPROPERTY(\x27ProductVersion\x27) AS ver, SERVERPROPERTY(\x27Edition\x27) AS ed");
  console.log(JSON.stringify(res.recordset[0]));
  await pool.close();
})().catch(() => process.exit(1));
' 2>/dev/null
}

start_db() {
  load_env
  if [[ -z "${SQL_ADMIN_PASSWORD}" || "${SQL_ADMIN_PASSWORD}" == CHANGE_ME* ]]; then
    echo "ERROR: SQL_ADMIN_PASSWORD must be configured in .env before starting SQL Server." >&2
    exit 1
  fi

  if out="$(NODE_PATH="${ROOT_DIR}/node_modules" probe_tds)"; then
    echo "SQL Server already running on ${SQL_HOST}:${SQL_PORT} (${out})"
    exit 0
  fi

  mkdir -p "${RUNTIME_DIR}"
  chmod 700 "${RUNTIME_DIR}"

  if [[ ! -x "${ROOTFS_DIR}/opt/mssql/bin/sqlservr" ]]; then
    echo "Exporting ${IMAGE_NAME} rootfs to ${ROOTFS_DIR} (RAM tmpfs, 0 disk cost)..."
    rm -rf "${ROOTFS_DIR}"
    mkdir -p "${ROOTFS_DIR}"
    local cid
    cid="$(docker create "${IMAGE_NAME}")"
    docker export "${cid}" | tar -xf - -C "${ROOTFS_DIR}"
    docker rm "${cid}" >/dev/null
  fi

  if [[ ! -f "${EXT4_IMG}" ]]; then
    echo "Creating 512M 4KB-block ext4 data image at ${EXT4_IMG}..."
    truncate -s 512M "${EXT4_IMG}"
    mkfs.ext4 -q -b 4096 "${EXT4_IMG}"
  fi

  local host_name
  host_name="$(hostname)"
  printf '127.0.0.1 localhost %s\n::1 localhost %s\n' "${host_name}" "${host_name}" > "${HOSTS_FILE}"

  cat <<EOF > "${MOUNT_SCRIPT}"
#!/bin/sh
mkdir -p /run/mssql-data
mount -o loop "${EXT4_IMG}" /run/mssql-data
chmod 777 /run/mssql-data
echo 1 > /proc/sys/net/ipv4/conf/all/route_localnet 2>/dev/null || true
EOF
  chmod +x "${MOUNT_SCRIPT}"

  umask 077
  printf 'MSSQL_SA_PASSWORD=%s\n' "${SQL_ADMIN_PASSWORD}" > "${RUN_ENV_FILE}"
  chmod 600 "${RUN_ENV_FILE}"

  cat <<EOF > "${RUN_SCRIPT}"
#!/usr/bin/env bash
set -euo pipefail
exec muvm --mem=3072 -e MSSQL_SA_PASSWORD -x "${MOUNT_SCRIPT}" --passt-args='-4' -p "${SQL_HOST}:${SQL_PORT}:1433" -- bwrap \\
  --unshare-user --uid 10001 --gid 0 \\
  --ro-bind "${ROOTFS_DIR}" / \\
  --ro-bind "${HOSTS_FILE}" /etc/hosts \\
  --ro-bind /etc/resolv.conf /etc/resolv.conf \\
  --ro-bind /sys /sys \\
  --bind /run/mssql-data /var/opt/mssql \\
  --tmpfs /tmp \\
  --dev /dev \\
  --tmpfs /dev/shm \\
  --proc /proc \\
  --setenv PATH /usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \\
  --setenv LD_LIBRARY_PATH /opt/mssql/lib \\
  --setenv HOME /var/opt/mssql \\
  --setenv HOSTNAME "${host_name}" \\
  --setenv MSSQL_RPC_PORT 13500 \\
  --setenv CONFIG_EDGE_BUILD 1 \\
  --setenv PAL_BOOT_WITH_MINIMAL_CONFIG 1 \\
  --setenv PAL_ENABLE_PAGE_ALIGNED_PE_FILE_CREATION 1 \\
  --setenv ACCEPT_EULA Y \\
  --setenv MSSQL_PID Developer \\
  /opt/mssql/bin/sqlservr
EOF
  chmod +x "${RUN_SCRIPT}"

  echo "Starting Azure SQL Edge (ARM64) inside 4KB-page muvm microVM on ${SQL_HOST}:${SQL_PORT}..."
  if has_systemd_user; then
    systemctl --user stop "${UNIT_NAME}.service" >/dev/null 2>&1 || true
    systemctl --user reset-failed "${UNIT_NAME}.service" >/dev/null 2>&1 || true
    systemd-run --user --quiet \
      --unit="${UNIT_NAME}" \
      --description="IT004 Local Azure SQL Edge Dev Sandbox" \
      --property="EnvironmentFile=${RUN_ENV_FILE}" \
      --property="StandardOutput=file:${LOG_FILE}" \
      --property="StandardError=file:${LOG_FILE}" \
      --property="KillMode=control-group" \
      "${RUN_SCRIPT}"
  else
    set -a
    # shellcheck disable=SC1090
    source "${RUN_ENV_FILE}"
    set +a
    nohup "${RUN_SCRIPT}" > "${LOG_FILE}" 2>&1 < /dev/null &
    echo $! > "${PID_FILE}"
  fi

  for i in $(seq 1 25); do
    if ! is_running; then
      echo "ERROR: SQL Server process exited prematurely. Check ${LOG_FILE}" >&2
      tail -n 30 "${LOG_FILE}" >&2 || true
      exit 1
    fi
    if [[ "${i}" -ge 3 ]]; then
      muvm -i -- ping -c 1 -W 1 10.0.0.1 >/dev/null 2>&1 || true
      if out="$(NODE_PATH="${ROOT_DIR}/node_modules" probe_tds)"; then
        echo "SQL Server ready on ${SQL_HOST}:${SQL_PORT} (${out})"
        exit 0
      fi
    fi
    sleep 2
  done

  echo "ERROR: Timed out waiting for SQL Server on ${SQL_HOST}:${SQL_PORT}. Check ${LOG_FILE}" >&2
  tail -n 30 "${LOG_FILE}" >&2 || true
  exit 1
}

stop_db() {
  if has_systemd_user && systemctl --user is-active --quiet "${UNIT_NAME}.service"; then
    systemctl --user stop "${UNIT_NAME}.service"
    echo "Stopped SQL Server systemd user unit (${UNIT_NAME}.service)."
    rm -f "${PID_FILE}"
    return 0
  fi
  if [[ -f "${PID_FILE}" ]]; then
    local pid
    pid="$(cat "${PID_FILE}")"
    kill "${pid}" 2>/dev/null || true
    rm -f "${PID_FILE}"
    echo "Stopped SQL Server (PID ${pid})."
  else
    echo "SQL Server is not running."
  fi
}

status_db() {
  load_env
  if out="$(NODE_PATH="${ROOT_DIR}/node_modules" probe_tds)"; then
    echo "RUNNING: SQL Server reachable at ${SQL_HOST}:${SQL_PORT} (${out})"
    exit 0
  else
    echo "STOPPED: SQL Server not reachable at ${SQL_HOST}:${SQL_PORT}"
    exit 1
  fi
}

case "${1:-status}" in
  start) start_db ;;
  stop) stop_db ;;
  status) status_db ;;
  *)
    echo "Usage: $0 {start|stop|status}" >&2
    exit 2
    ;;
esac
