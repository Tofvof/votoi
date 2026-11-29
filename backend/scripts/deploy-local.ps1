$ErrorActionPreference = 'Stop'
$backendPath = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$envPath = Join-Path $backendPath '.env'
if (-not (Test-Path $envPath)) {
  throw 'backend/.env is missing. Copy backend/.env.example and set the generated local credentials first.'
}

$settings = @{}
foreach ($line in [System.IO.File]::ReadAllLines($envPath)) {
  $trimmed = $line.Trim()
  if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
  $separator = $trimmed.IndexOf('=')
  if ($separator -lt 1) { continue }
  $settings[$trimmed.Substring(0, $separator)] = $trimmed.Substring($separator + 1)
}

$applicationUrl = $settings['DATABASE_URL']
$migrationsUrl = $settings['MIGRATIONS_DATABASE_URL']
if (-not $applicationUrl -or -not $migrationsUrl) {
  throw 'backend/.env must define DATABASE_URL and MIGRATIONS_DATABASE_URL.'
}

$originalDatabaseUrl = [Environment]::GetEnvironmentVariable('DATABASE_URL', 'Process')
Push-Location $backendPath
try {
  $env:DATABASE_URL = $migrationsUrl
  npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'Prisma migrations failed.' }

  $env:DATABASE_URL = $applicationUrl
  npm run db:seed
  if ($LASTEXITCODE -ne 0) { throw 'Database seeding failed.' }
}
finally {
  if ($null -eq $originalDatabaseUrl) {
    Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  } else {
    $env:DATABASE_URL = $originalDatabaseUrl
  }
  Pop-Location
}
