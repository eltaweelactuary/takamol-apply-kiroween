# End-to-end smoke test against the live Worker with a throwaway Firebase user.
# Creates the user, grants 1 test credit in D1, runs one generation, then deletes everything.
$ErrorActionPreference = 'Stop'
$apiKey = $env:FIREBASE_WEB_API_KEY   # Firebase web API key of your project (see web/config.js)
if (-not $apiKey) { throw 'Set FIREBASE_WEB_API_KEY first' }
$api = 'https://takamol-apply-api.atomiceltaweel.workers.dev'
$wr = Join-Path $PSScriptRoot '..\node_modules\.bin\wrangler.cmd'
$email = "e2e-$([guid]::NewGuid().ToString('N').Substring(0,8))@example.com"

$su = Invoke-RestMethod "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$apiKey" -Method Post `
  -ContentType 'application/json' -Body (@{ email = $email; password = [guid]::NewGuid().ToString(); returnSecureToken = $true } | ConvertTo-Json)
$h = @{ Authorization = "Bearer $($su.idToken)" }
"1. signed up test user"

$me = Invoke-RestMethod "$api/api/me" -Headers $h
"2. /api/me credits=$($me.account.credits) trial=$($me.account.freeTrialAvailable) (unverified email -> no trial expected)"

try { Invoke-RestMethod "$api/api/generate" -Method Post -Headers $h -ContentType 'application/json' -Body ('{"cvText":"' + ('x' * 250) + '","postingText":"Data analyst"}') | Out-Null; "3. UNEXPECTED: generated without credits" }
catch { "3. generate without credits -> $($_.Exception.Response.StatusCode.value__) (402 expected)" }

& $wr d1 execute takamol-apply --remote --command "UPDATE users SET credits = 1 WHERE uid = '$($su.localId)';" --yes 2>&1 | Out-Null
"4. granted 1 test credit"

$cv = @"
Mona Hassan - Data Analyst, Cairo, Egypt. mona.test@example.com
EXPERIENCE
Data Analyst, Nile Retail (2022-2025): built weekly sales dashboards in Power BI for 40 stores; automated Excel reports with Python (pandas), cutting report time from 6 hours to 1 hour per week; wrote SQL queries on a 20M-row sales table.
Junior Analyst, Delta Telecom (2020-2022): cleaned customer data in SQL Server; supported churn analysis in Excel.
EDUCATION
B.Com, Cairo University, 2020.
SKILLS
SQL, Python (pandas), Power BI, Excel, basic statistics.
"@
$posting = @"
Senior Data Analyst - Gulf Retail Group, Riyadh. Requirements: 3+ years in data analysis, advanced SQL, Power BI or Tableau, Python, experience in retail, stakeholder communication, Arabic and English. Nice to have: forecasting, Azure.
"@
$body = @{ cvText = $cv; postingText = $posting; images = @() } | ConvertTo-Json -Depth 4
$sw = [Diagnostics.Stopwatch]::StartNew()
$out = Invoke-RestMethod "$api/api/generate" -Method Post -Headers $h -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 180
"5. generate OK in $([int]$sw.Elapsed.TotalSeconds)s source=$($out.source) fit=$($out.panel.fit_score) job='$($out.panel.job.title)' gaps=$(@($out.panel.gaps).Count) experts=$(@($out.panel.experts).Count)"
"   cv chars=$($out.documents.cv_markdown.Length) cover letter words=$(($out.documents.cover_letter -split '\s+').Count) credits left=$($out.account.credits)"
$cvOut = $out.documents.cv_markdown
foreach ($fake in 'Azure','Tableau','forecast','Master','MBA','certified') { if ($cvOut -match $fake) { "   CHECK: CV mentions '$fake' (not in source CV)" } }

$run = Invoke-RestMethod "$api/api/runs/$($out.id)" -Headers $h
"6. stored run readable: $([bool]$run.documents.cv_markdown)"

Invoke-RestMethod "$api/api/me" -Method Delete -Headers $h | Out-Null
Invoke-RestMethod "https://identitytoolkit.googleapis.com/v1/accounts:delete?key=$apiKey" -Method Post -ContentType 'application/json' -Body (@{ idToken = $su.idToken } | ConvertTo-Json) | Out-Null
"7. deleted test account (API + Firebase)"
