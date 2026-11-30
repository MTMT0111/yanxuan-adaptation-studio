param([ValidateRange(1024, 65535)][int]$Port = 4175)

$ErrorActionPreference = 'Stop'
$previousSecret = $env:ZHIHU_ACCESS_SECRET
$previousPort = $env:STORY_DIAGNOSIS_PORT

try {
    if (-not $previousSecret) {
        $secretInput = Read-Host 'Zhihu Access Secret' -AsSecureString
        $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretInput)
        try {
            $env:ZHIHU_ACCESS_SECRET = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
        } finally {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
            $secretInput.Dispose()
        }
    }
    if ([string]::IsNullOrWhiteSpace($env:ZHIHU_ACCESS_SECRET)) {
        throw 'Enter an Access Secret from https://developer.zhihu.com/profile.'
    }

    $env:STORY_DIAGNOSIS_PORT = $Port
    & node (Join-Path $PSScriptRoot 'server.mjs')
    if ($LASTEXITCODE -ne 0) { throw "Server exited with code $LASTEXITCODE." }
} finally {
    $env:ZHIHU_ACCESS_SECRET = $previousSecret
    $env:STORY_DIAGNOSIS_PORT = $previousPort
}
