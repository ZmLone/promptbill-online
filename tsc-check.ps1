param($ErrorActionPreference = 'SilentlyContinue')
$dir = 'c:\Users\ZEESHAN MUSHTAQ\Documents\promptbill-rebuild\promptbill-online'
Write-Host "Running TypeScript check in $dir" -ForegroundColor Cyan
Set-Location $dir
$result = & npx tsc --noEmit 2>&1
if ($result) {
    Write-Host "TYPE ERRORS FOUND:" -ForegroundColor Red
    $result | ForEach-Object { Write-Host $_ }
    exit 1
} else {
    Write-Host "SUCCESS: No TypeScript errors" -ForegroundColor Green
    exit 0
}