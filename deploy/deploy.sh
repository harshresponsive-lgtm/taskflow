#!/bin/sh

set -eu
umask 077

# ==========================================
# 1. RECEIVE DEPLOYMENT PARAMETERS
# ==========================================

if [ "$#" -ne 3 ]; then
    echo "ERROR: Expected IMAGE_BASE, IMAGE_TAG and COMPOSE_CONTENT"
    exit 2
fi

IMAGE_BASE="$1"
IMAGE_TAG="$2"
COMPOSE_CONTENT="$3"

export IMAGE_BASE IMAGE_TAG
export DOCKER_CONFIG=/root/.docker

DEPLOY_DIR="/opt/taskflow"

echo "======================================"
echo "TaskFlow production deployment"
echo "Version: $IMAGE_TAG"
echo "======================================"

# ==========================================
# 2. VALIDATE SERVER PREREQUISITES
# ==========================================

cd "$DEPLOY_DIR"

if [ ! -s .env ]; then
    echo "ERROR: Production .env file is missing"
    exit 1
fi

if ! systemctl is-active --quiet docker; then
    echo "ERROR: Docker service is not running"
    exit 1
fi

if systemctl is-active --quiet nginx; then
    echo "ERROR: Host NGINX is running on port 80"
    exit 1
fi

# ==========================================
# 3. RECEIVE PRODUCTION COMPOSE FILE
# ==========================================

NEXT_COMPOSE=$(mktemp "$DEPLOY_DIR/compose.next.XXXXXX.yaml")

trap 'rm -f "$NEXT_COMPOSE"' EXIT

printf '%s' "$COMPOSE_CONTENT" | base64 -d > "$NEXT_COMPOSE"

# Reusable Docker Compose command
compose() {
    docker compose \
        --project-name taskflow \
        --env-file "$DEPLOY_DIR/.env" \
        -f "$NEXT_COMPOSE" "$@"
}

echo "Validating production configuration..."

compose config --quiet

# ==========================================
# 4. PULL NEW APPLICATION IMAGES
# ==========================================

echo "Pulling frontend and backend images..."

compose pull backend frontend

# ==========================================
# 5. START OR UPDATE CONTAINERS
# ==========================================

echo "Starting TaskFlow services..."

compose up -d \
    --no-build \
    --wait \
    --wait-timeout 120

# ==========================================
# 6. VERIFY DATABASE CONNECTION
# ==========================================

echo "Checking PostgreSQL connection..."

compose exec -T db sh -c \
    'PGPASSWORD="$POSTGRES_PASSWORD" psql \
    -h 127.0.0.1 \
    -U taskflow \
    -d taskflow \
    -v ON_ERROR_STOP=1 \
    -c "SELECT 1;"'

# ==========================================
# 7. VERIFY FRONTEND AVAILABILITY
# ==========================================

echo "Checking frontend availability..."

curl --fail --silent --show-error \
    --retry 5 \
    --retry-all-errors \
    --retry-delay 3 \
    --max-time 10 \
    http://127.0.0.1/ > /dev/null

# ==========================================
# 8. SAVE SUCCESSFUL CONFIGURATION
# ==========================================

chmod 640 "$NEXT_COMPOSE"
mv "$NEXT_COMPOSE" "$DEPLOY_DIR/compose.yaml"

printf 'IMAGE_BASE=%s\nIMAGE_TAG=%s\n' \
    "$IMAGE_BASE" "$IMAGE_TAG" \
    > "$DEPLOY_DIR/release.env"

# ==========================================
# 9. DISPLAY DEPLOYMENT STATUS
# ==========================================

docker compose \
    --project-name taskflow \
    --env-file "$DEPLOY_DIR/.env" \
    -f "$DEPLOY_DIR/compose.yaml" ps

echo "======================================"
echo "TaskFlow deployment successful"
echo "Version: $IMAGE_TAG"
echo "======================================"

echo "TASKFLOW_DEPLOY_OK"