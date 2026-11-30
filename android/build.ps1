param(
    [string]$Sdk = "$env:LOCALAPPDATA/Android/Sdk",
    [string]$Jdk = $env:JAVA_HOME
)

$ErrorActionPreference = 'Stop'
if (-not $Jdk) {
    $Jdk = Get-ChildItem "$env:USERPROFILE/.jdks" -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Path "$($_.FullName)/bin/javac.exe" } |
        Sort-Object Name -Descending | Select-Object -ExpandProperty FullName -First 1
}
if (-not $Jdk) { throw 'Indica la ruta al JDK con -Jdk.' }
$env:JAVA_HOME = $Jdk
$tools = Join-Path $Sdk 'build-tools/36.0.0'
$platform = Join-Path $Sdk 'platforms/android-36/android.jar'
$root = Split-Path $PSScriptRoot
$out = Join-Path $PSScriptRoot 'out'
$stage = Join-Path $out ('build-' + [guid]::NewGuid().ToString('N'))
$signing = Join-Path $PSScriptRoot '.signing'
$keyPath = Join-Path $signing 'qori-farma.p12'
$passwordPath = Join-Path $signing 'password.txt'

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Falló $Program (código $LASTEXITCODE)." }
}

Push-Location -LiteralPath $root
try {
    Invoke-Checked npm.cmd @('run', 'build')
    if (-not (Select-String -Path 'dist/assets/*.js' -Pattern 'sb_publishable_' -SimpleMatch -Quiet)) {
        throw 'Configura la URL y clave publicable de Supabase para compilar el APK.'
    }
    New-Item -ItemType Directory -Path "$stage/res/drawable-nodpi","$stage/assets","$stage/classes","$stage/dex",$signing -Force | Out-Null
    Copy-Item -LiteralPath 'dist' -Destination "$stage/assets/web" -Recurse
    Copy-Item -LiteralPath 'public/icons/qori-512.png' -Destination "$stage/res/drawable-nodpi/qori.png"

    Invoke-Checked "$tools/aapt2.exe" @('compile', '--dir', "$stage/res", '-o', "$stage/resources.zip")
    Invoke-Checked "$tools/aapt2.exe" @('link', '-I', $platform, '--manifest', "$PSScriptRoot/AndroidManifest.xml", '-o', "$stage/base.apk", "$stage/resources.zip")
    Invoke-Checked "$Jdk/bin/javac.exe" @('--release', '8', '-encoding', 'UTF-8', '-classpath', $platform, '-d', "$stage/classes", "$PSScriptRoot/MainActivity.java")
    $classes = Get-ChildItem -LiteralPath "$stage/classes" -File -Recurse -Filter '*.class' | Select-Object -ExpandProperty FullName
    Invoke-Checked "$tools/d8.bat" (@('--lib', $platform, '--min-api', '23', '--output', "$stage/dex") + $classes)
    Invoke-Checked "$Jdk/bin/jar.exe" @('uf', "$stage/base.apk", '-C', "$stage/dex", 'classes.dex', '-C', $stage, 'assets')
    Invoke-Checked "$tools/zipalign.exe" @('-f', '4', "$stage/base.apk", "$stage/aligned.apk")

    if (-not (Test-Path -LiteralPath $keyPath)) {
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        $env:QORI_APK_SIGNING_PASSWORD = [Convert]::ToBase64String($bytes)
        Invoke-Checked "$Jdk/bin/keytool.exe" @('-genkeypair', '-keystore', $keyPath, '-storetype', 'PKCS12', '-storepass:env', 'QORI_APK_SIGNING_PASSWORD', '-alias', 'qori-farma', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000', '-dname', 'CN=Qori Farma')
        [IO.File]::WriteAllText($passwordPath, $env:QORI_APK_SIGNING_PASSWORD)
    }
    $env:QORI_APK_SIGNING_PASSWORD = [IO.File]::ReadAllText($passwordPath)
    $apk = Join-Path $out 'Qori-Farma.apk'
    Invoke-Checked "$tools/apksigner.bat" @('sign', '--ks', $keyPath, '--ks-pass', 'env:QORI_APK_SIGNING_PASSWORD', '--ks-key-alias', 'qori-farma', '--out', $apk, "$stage/aligned.apk")
    Invoke-Checked "$tools/apksigner.bat" @('verify', '--verbose', $apk)
    Write-Output $apk
} finally {
    Remove-Item Env:QORI_APK_SIGNING_PASSWORD -ErrorAction SilentlyContinue
    Pop-Location
}
