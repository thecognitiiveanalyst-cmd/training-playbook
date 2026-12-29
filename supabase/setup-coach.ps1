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
$secure = Read-Host "Paste your BILLED Gemini key (it stays hidden), then press Enter" -AsSecureString
$key = [Net.NetworkCredential]::new("", $secure).Password.Trim()
if ($key.Length -lt 20) { Write-Host "That does not look like a key. Run this again."; exit 1 }
$env:GEMINI_API_KEY = $key
try {
  node coach-eval.mjs --check
  if ($LASTEXITCODE) { Write-Host "Nothing was changed. Tell Claude: the key was refused."; exit 1 }
  npx.cmd -y supabase@latest secrets set "GEMINI_API_KEY=$key" --project-ref $ref
  if ($LASTEXITCODE) { Write-Host "The key was not saved. Run this again."; exit 1 }
  Write-Host "Key saved. Now 8 practice days with made-up data. This takes a few minutes; leave the window open."
  node coach-eval.mjs
}
finally { Remove-Item Env:GEMINI_API_KEY }
Write-Host "Done. Go back to Claude and say: done"
