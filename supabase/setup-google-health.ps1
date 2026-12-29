# Sets the Google Health API OAuth secrets on Supabase (project: training-playbook).
# Never echoes or writes your secret to disk.
$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

$cid = (Read-Host "Paste Google Health OAuth Client ID (ends with .apps.googleusercontent.com)").Trim()
if (-not $cid) { Write-Error "Client ID cannot be empty."; exit 1 }

$sec = Read-Host "Paste Google Health OAuth Client Secret (hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try {
  $cs = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr).Trim()
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
if (-not $cs) { Write-Error "Client Secret cannot be empty."; exit 1 }

npx supabase secrets set --project-ref ufulshgwdukeygcrakze "GOOGLE_HEALTH_CLIENT_ID=$cid" "GOOGLE_HEALTH_CLIENT_SECRET=$cs"
if ($LASTEXITCODE -eq 0) {
  Write-Host "Saved Google Health secrets on Supabase. Open Baseline > Profile and tap Connect Google Health." -ForegroundColor Green
} else {
  Write-Error "Failed to set secrets (exit $LASTEXITCODE)."
}
