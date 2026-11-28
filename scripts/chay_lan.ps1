# Chay he thong tren LAPTOP cho mang noi bo (N13, 28/11/2026) - dien thoai lam tram camera noi thang toi laptop.
#
# Vi sao: do 28/11 tren link cong khai, moi khung nhan dien mat 0,5-2,5 giay chi de tai len VPS (ping ~130 ms), dien
# thoai chi gui duoc ~1,2 khung/giay. Trong LAN: vai ms, CPU laptop nhanh hon VPS nhieu.
#
# Cach dung (PowerShell, tai thu muc goc repo):
#   powershell -ExecutionPolicy Bypass -File scripts\chay_lan.ps1                 # buoi tap N7 (CSDL dau_tapduot)
#   powershell -ExecutionPolicy Bypass -File scripts\chay_lan.ps1 -Csdl dau_sukien   # su kien that N8
#
# Script KHONG doc / in backend\.env (mat khau CSDL). Truoc lan dau: lam muc 1.1 cua
# docs/do-so-lieu/HUONG_DAN_TAP_DUOT_N7.md (tao CSDL rieng, doi ten CSDL trong backend\.env, bat MEASURE_LOG_DIR) va cai
# chung chi goc mkcert len dien thoai (docs/HUONG_DAN_THU_DIEN_THOAI.md).
param(
    [string]$Csdl = "dau_tapduot",
    [int]$CongBackend = 8000,
    [int]$CongFrontend = 5173
)

$ErrorActionPreference = "Stop"
$goc = Split-Path -Parent $PSScriptRoot
$feEnv = Join-Path $goc "frontend\.env"

function Tim-IpLan {
    # Uu tien card Wi-Fi co cong ra mang (default gateway); bo dia chi tu cap 169.254.x.x.
    $cfg = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" }
    $wifi = $cfg | Where-Object { $_.InterfaceAlias -match "Wi-?Fi|Wireless|WLAN" } | Select-Object -First 1
    $chon = if ($wifi) { $wifi } else { $cfg | Select-Object -First 1 }
    if (-not $chon) { return $null }
    return ($chon.IPv4Address | Where-Object { $_.IPAddress -notlike "169.254.*" } | Select-Object -First 1).IPAddress
}

$ip = Tim-IpLan
if (-not $ip) {
    Write-Host "CHUA: khong tim thay IP Wi-Fi. Noi laptop vao Wi-Fi (hoac bat diem phat tren dien thoai) roi chay lai." -ForegroundColor Red
    exit 1
}
$diaChi = "https://${ip}:$CongFrontend"
Write-Host "IP LAN cua laptop: $ip  ->  dien thoai mo $diaChi" -ForegroundColor Cyan

# Ma QR ghep tram / dang ky lay dia chi nay - de trong thi dien thoai quet QR se mo localhost.
$dong = "VITE_PUBLIC_BASE_URL=$diaChi"
# Gan @(...) TRUC TIEP: file mot dong thi Get-Content (va ca bieu thuc if) tra CHUOI, cong them dong se noi chuoi.
$noiDung = @()
if (Test-Path $feEnv) { $noiDung = @(Get-Content $feEnv -Encoding UTF8) }
if ($noiDung -match "^VITE_PUBLIC_BASE_URL=") {
    $noiDung = @($noiDung -replace "^VITE_PUBLIC_BASE_URL=.*$", $dong)
} else {
    $noiDung += $dong
}
# Ghi UTF-8 KHONG BOM: PowerShell 5.1 `Set-Content -Encoding UTF8` them BOM, bien dau tien cua .env se doc sai.
[System.IO.File]::WriteAllLines($feEnv, [string[]]$noiDung, (New-Object System.Text.UTF8Encoding $false))
Write-Host "Da dat $dong trong frontend\.env"

# Backend chi nghe tren may (Vite proxy chuyen /api va WebSocket toi day) - khong mo cong 8000 ra LAN.
Start-Process powershell -WorkingDirectory (Join-Path $goc "backend") -ArgumentList @(
    "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='DAU backend'; .venv\Scripts\python -m uvicorn app.main:app --port $CongBackend"
)
Start-Process powershell -WorkingDirectory (Join-Path $goc "frontend") -ArgumentList @(
    "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='DAU frontend'; npm run dev -- --host --port $CongFrontend"
)

Write-Host "Cho backend khoi dong..."
$san = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://127.0.0.1:$CongBackend/api/health" | Out-Null
        $san = $true
        break
    } catch {
        Start-Sleep -Seconds 1
    }
}
if (-not $san) {
    Write-Host "CHUA: backend chua tra loi sau 60 giay - xem loi o cua so 'DAU backend'." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "Kiem tra tu dong (CSDL $Csdl, so lieu do, mo hinh, HTTPS, chung chi):" -ForegroundColor Cyan
Push-Location (Join-Path $goc "backend")
try {
    & .venv\Scripts\python -m app.commands.kiem_tra_tap_duot --csdl $Csdl
} finally {
    Pop-Location
}

Write-Host ""
Write-Host "Xong. Tren laptop mo $diaChi (dang nhap Truong ban). Dien thoai cung Wi-Fi quet ma QR tram." -ForegroundColor Green
Write-Host "Con muc CHUA o tren thi sua roi chay lai script. Tat: dong hai cua so 'DAU backend' va 'DAU frontend'."
