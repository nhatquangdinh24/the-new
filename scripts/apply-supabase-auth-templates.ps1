$ErrorActionPreference = "Stop"

$secureToken = Read-Host "Scoped Supabase PAT (Project Settings: Read-write)" -AsSecureString
$tokenPtr = [IntPtr]::Zero
$token = $null
$pushed = $false
$exitCode = 0

try {
    $tokenPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPtr)

    $repoRoot = Split-Path -Parent $PSScriptRoot
    Push-Location $repoRoot
    $pushed = $true

    $env:SUPABASE_ACCESS_TOKEN = $token
    npm run supabase:apply-auth-templates
    $exitCode = $LASTEXITCODE
}
catch {
    Write-Error $_
    $exitCode = 1
}
finally {
    Remove-Item Env:SUPABASE_ACCESS_TOKEN -ErrorAction SilentlyContinue
    $token = $null
    if ($tokenPtr -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPtr)
    }
    if ($pushed) {
        Pop-Location
    }
}

exit $exitCode
