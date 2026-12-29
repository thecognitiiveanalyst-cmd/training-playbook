# One paste: checks your billed Gemini key works, stores it in Supabase, then runs the 8 practice days.
# The key is never written to a file or shown.
$ref = "ufulshgwdukeygcrakze"
Set-Location (Split-Path $PSScriptRoot)
npx.cmd -y supabase@latest projects list | Out-Null
if ($LASTEXITCODE) {
  Write-Host "Approve the Supabase sign-in in the browser."
  npx.cmd -y supabase@latest login
  if ($LASTEXITCODE) { Write-Host "Sign-in did not finish. Run this again."; exit 1 }
}
try {
  # A wrong paste just asks again.
  while ($true) {
    $secure = Read-Host "Paste your Gemini key (it stays hidden), then press Enter" -AsSecureString
    $key = [Net.NetworkCredential]::new("", $secure).Password.Trim()
    if ($key.Length -lt 30 -or $key.Length -gt 80 -or $key -match "\s") {
      Write-Host "That was not the key ($($key.Length) characters). Click the two-squares button next to the key, then paste here again."
      continue
    }
    $env:GEMINI_API_KEY = $key
    node coach-eval.mjs --check
    if (-not $LASTEXITCODE) { break }
    Write-Host "Nothing was changed. Copy the key again and paste it, or close this window and tell Claude."
  }
  npx.cmd -y supabase@latest secrets set "GEMINI_API_KEY=$key" --project-ref $ref
  if ($LASTEXITCODE) { Write-Host "The key was not saved. Run this again."; exit 1 }
  Write-Host "Key saved. Now 8 practice days with made-up data. This takes a few minutes; leave the window open."
  node coach-eval.mjs
}
finally { Remove-Item Env:GEMINI_API_KEY }
Write-Host "Done. Go back to Claude and say: done"
