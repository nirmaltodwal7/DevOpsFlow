#!/usr/bin/env bash
set -euo pipefail

# Local Kind Kubernetes demonstration script (no AWS account required)
CLUSTER_NAME="devopsflow-demo"

echo "[1/5] Creating Kind cluster ($CLUSTER_NAME)..."
kind create cluster --name "$CLUSTER_NAME" || true

echo "[2/5] Building local Docker images..."
docker build -t devopsflow-backend:latest ./backend
docker build -t devopsflow-frontend:latest ./frontend

echo "[3/5] Loading images into Kind..."
kind load docker-image devopsflow-backend:latest --name "$CLUSTER_NAME"
kind load docker-image devopsflow-frontend:latest --name "$CLUSTER_NAME"

echo "[4/5] Applying staging Kustomize overlay..."
kubectl apply -k kubernetes/overlays/staging

echo "[5/5] Waiting for deployments..."
kubectl rollout status deployment/backend -n staging --timeout=120s
kubectl rollout status deployment/frontend -n staging --timeout=120s

echo "Demo ready! Port-forward frontend with:"
echo "  kubectl port-forward svc/frontend 5173:80 -n staging"
