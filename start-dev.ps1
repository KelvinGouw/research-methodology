# start-dev.ps1
# Run this script from the root of the project to start both servers

$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host ""
Write-Host "=== Research Platform Dev Starter ===" -ForegroundColor Cyan
Write-Host ""

# Kill any existing processes on ports 3000 and 3001
foreach ($port in @(3000, 3001)) {
    $result = netstat -ano | Select-String ":$port " | Select-String "LISTENING"
    if ($result) {
        $proc = ($result -split '\s+')[-1]
        Stop-Process -Id $proc -Force -ErrorAction SilentlyContinue
        Write-Host "[INFO] Freed port $port (was used by PID $proc)" -ForegroundColor Gray
    }
}

# Check if backend .env exists
$envFile = Join-Path $ROOT "backend\.env"
if (-not (Test-Path $envFile)) {
    Write-Host "[ERROR] backend\.env not found. Copy from .env.example and fill in your values." -ForegroundColor Red
    exit 1
}

# Check if DATABASE_URL is still placeholder
$envContent = Get-Content $envFile -Raw
if ($envContent -match "user:password" -or $envContent -match "PASSWORD_KAMU") {
    Write-Host "[WARNING] DATABASE_URL in backend\.env looks like a placeholder." -ForegroundColor Yellow
    Write-Host "          Edit backend\.env and set the correct PostgreSQL credentials." -ForegroundColor Yellow
    Write-Host ""
    $continue = Read-Host "Continue anyway? (y/N)"
    if ($continue -ne "y" -and $continue -ne "Y") { exit 1 }
}

# Start backend in new window
Write-Host "[1/2] Starting backend (port 3001)..." -ForegroundColor Green
$backendPath = Join-Path $ROOT "backend"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backendPath'; Write-Host 'Backend starting...' -ForegroundColor Cyan; npm run dev"

Start-Sleep -Seconds 2

# Start frontend in new window
Write-Host "[2/2] Starting frontend (port 3000)..." -ForegroundColor Green
$frontendPath = Join-Path $ROOT "frontend"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$frontendPath'; Write-Host 'Frontend starting...' -ForegroundColor Cyan; npm run dev"

Write-Host ""
Write-Host "Both servers are starting in separate windows." -ForegroundColor Cyan
Write-Host "  Frontend : http://localhost:3000" -ForegroundColor White
Write-Host "  Backend  : http://localhost:3001" -ForegroundColor White
Write-Host ""
Write-Host "Wait a few seconds, then open http://localhost:3000 in your browser." -ForegroundColor Gray
