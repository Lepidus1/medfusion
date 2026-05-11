#!/bin/bash
# MedFusion VPS Setup Script
# Run once on a fresh Ubuntu/Debian VPS:  bash setup-vps.sh

set -e

echo "=== MedFusion VPS Setup ==="

# 1. Install Docker
if ! command -v docker &>/dev/null; then
  echo "[1/5] Installing Docker..."
  curl -fsSL https://get.docker.com | sh
  systemctl enable docker
  systemctl start docker
else
  echo "[1/5] Docker already installed."
fi

# 2. Install Docker Compose plugin
if ! docker compose version &>/dev/null; then
  echo "[2/5] Installing Docker Compose plugin..."
  apt-get install -y docker-compose-plugin
else
  echo "[2/5] Docker Compose already installed."
fi

# 3. Create .env from example
if [ ! -f .env ]; then
  echo "[3/5] Creating .env file..."
  cp .env.example .env

  # Generate a secure JWT secret
  JWT_SECRET=$(openssl rand -hex 32)
  sed -i "s/change_this_to_a_random_secret_at_least_32_chars/$JWT_SECRET/" .env

  echo ""
  echo ">>> IMPORTANT: Edit .env and set your ADMIN_PASSWORD and (optionally) TELEGRAM_BOT_TOKEN"
  echo ">>> Run:  nano .env"
  echo ""
else
  echo "[3/5] .env already exists."
fi

# 4. Build and start
echo "[4/5] Building and starting MedFusion..."
docker compose up -d --build

# 5. Pull MedGemma 4B model
echo "[5/5] Pulling MedGemma 4B model (this may take a while)..."
docker exec medfusion-ollama ollama pull medgemma:4b

echo ""
echo "=== MedFusion is running! ==="
echo "Dashboard: http://$(curl -s ifconfig.me)"
echo ""
echo "To view logs:  docker compose logs -f"
echo "To stop:       docker compose down"
echo ""
echo "NEXT STEPS:"
echo "  1. Point a domain to this server"
echo "  2. Set up HTTPS with Caddy: https://caddyserver.com"
echo "     (Add a Caddyfile with 'yourdomain.com { reverse_proxy frontend:80 }')"
