# Live check of send tracking with a throwaway Firebase user: prepare -> sent -> open pixel -> click -> list -> delete.
$ErrorActionPreference = 'Stop'
$apiKey = $env:FIREBASE_WEB_API_KEY   # Firebase web API key of your project (see web/config.js)
if (-not $apiKey) { throw 'Set FIREBASE_WEB_API_KEY first' }
$api = 'https://takamol-apply-api.atomiceltaweel.workers.dev'
$wr = Join-Path $PSScriptRoot '..\node_modules\.bin\wrangler.cmd'
$email = "e2e-$([guid]::NewGuid().ToString('N').Substring(0,8))@example.com"

$su = Invoke-RestMethod "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$apiKey" -Method Post `
  -ContentType 'application/json' -Body (@{ email = $email; password = [guid]::NewGuid().ToString(); returnSecureToken = $true } | ConvertTo-Json)
$h = @{ Authorization = "Bearer $($su.idToken)" }
Invoke-RestMethod "$api/api/me" -Headers $h | Out-Null
"1. test user ready"

try { Invoke-RestMethod "$api/api/sends" -Method Post -Headers $h -ContentType 'application/json' -Body '{"to":"not-an-email","links":[]}' | Out-Null; "2. UNEXPECTED: bad recipient accepted" }
catch { "2. bad recipient -> $($_.Exception.Response.StatusCode.value__) (400 expected)" }

$p = Invoke-RestMethod "$api/api/sends" -Method Post -Headers $h -ContentType 'application/json' `
  -Body '{"to":"hr@example.com","subject":"Test","links":["https://linkedin.com/in/test","https://takamol.uk/"]}'
"3. prepared id=$($p.id) pixel=$($p.pixel) links=$($p.links.Count)"

Invoke-RestMethod "$api/api/sends/$($p.id)/result" -Method Post -Headers $h -ContentType 'application/json' -Body '{"ok":true}' | Out-Null
& $wr d1 execute takamol-apply --remote --command "UPDATE sends SET sent_at = sent_at - 120000 WHERE id = '$($p.id)';" --yes 2>&1 | Out-Null
"4. marked sent (moved past the 30 s grace window)"

$px = Invoke-WebRequest $p.pixel -UseBasicParsing
"5. pixel -> $($px.StatusCode) $($px.Headers['Content-Type']) $($px.RawContentLength) bytes"

$r = Invoke-WebRequest $p.links[0] -MaximumRedirection 0 -UseBasicParsing -ErrorAction SilentlyContinue
"6. click -> $($r.StatusCode) Location=$($r.Headers.Location)"
try { Invoke-WebRequest "$api/t/c/$($p.id)/9" -UseBasicParsing | Out-Null; "7. UNEXPECTED: unknown link redirected" }
catch { "7. unknown link index -> $($_.Exception.Response.StatusCode.value__) (404 expected, no open redirect)" }

Start-Sleep -Seconds 3
$l = Invoke-RestMethod "$api/api/sends" -Headers $h
$s = $l.sends[0]
"8. list: opens=$($s.open_count) clicks=$($s.click_count) link0 clicks=$($s.links[0].clicks) link1 clicks=$($s.links[1].clicks)"

Invoke-RestMethod "$api/api/me" -Method Delete -Headers $h | Out-Null
$left = & $wr d1 execute takamol-apply --remote --command "SELECT COUNT(*) AS n FROM sends WHERE id = '$($p.id)';" --json --yes 2>$null | ConvertFrom-Json
"9. account deleted; sends rows left = $($left[0].results[0].n) (0 expected)"
Invoke-RestMethod "https://identitytoolkit.googleapis.com/v1/accounts:delete?key=$apiKey" -Method Post -ContentType 'application/json' -Body (@{ idToken = $su.idToken } | ConvertTo-Json) | Out-Null
"10. Firebase test user deleted"
