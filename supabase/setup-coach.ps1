# Signs this PC in to Supabase and stores your Gemini key there. The key is not saved or shown here.
$ref = "ufulshgwdukeygcrakze"
Write-Host "Step 1 of 2: approve the Supabase sign-in in the browser."
npx.cmd -y supabase@latest login
if ($LASTEXITCODE) { Write-Host "Sign-in did not finish. Run this again."; exit 1 }
$secure = Read-Host "Step 2 of 2: paste your Gemini key (it stays hidden), then press Enter" -AsSecureString
$key = [Net.NetworkCredential]::new("", $secure).Password.Trim()
if ($key.Length -lt 20) { Write-Host "That does not look like a key. Run this again."; exit 1 }
npx.cmd -y supabase@latest secrets set "GEMINI_API_KEY=$key" --project-ref $ref
if ($LASTEXITCODE) { Write-Host "The key was not saved. Run this again."; exit 1 }
Write-Host "Done. Go back to Claude and say: done"
