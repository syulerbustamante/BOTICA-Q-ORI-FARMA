$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$appSource = Join-Path $PSScriptRoot 'QoriFarma.cs'
$setupSource = Join-Path $PSScriptRoot 'Setup.cs'
$out = Join-Path $PSScriptRoot 'out'
$stage = Join-Path $out ('build-' + [guid]::NewGuid().ToString('N'))
$sdk = Join-Path $stage 'webview2'
$payload = Join-Path $stage 'payload'
$csc = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$package = Join-Path $out 'webview2.nupkg'
$version = '1.0.4370.26'

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Falló $Program (código $LASTEXITCODE)." }
}

New-Item -ItemType Directory -Force -Path $out,$sdk,$payload | Out-Null
if (-not (Test-Path -LiteralPath $package)) {
    $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    Invoke-Checked curl.exe @('--fail','--silent','--show-error','--location',$url,'--output',"$package.tmp")
    Move-Item -LiteralPath "$package.tmp" -Destination $package
}
Invoke-Checked tar.exe @('-xf', $package, '-C', $sdk)
Push-Location -LiteralPath $root
try {
    Invoke-Checked npm.cmd @('run','build')
    if (-not (Select-String -Path 'dist/assets/*.js' -Pattern 'sb_publishable_' -SimpleMatch -Quiet)) {
        throw 'Configura la URL y clave publicable de Supabase para compilar el instalador.'
    }
    Copy-Item -LiteralPath 'dist' -Destination "$payload/web" -Recurse
    Copy-Item -LiteralPath "$sdk/lib/net462/Microsoft.Web.WebView2.Core.dll","$sdk/lib/net462/Microsoft.Web.WebView2.WinForms.dll","$sdk/runtimes/win-x64/native/WebView2Loader.dll" -Destination $payload
    Copy-Item -LiteralPath "$sdk/LICENSE.txt" -Destination "$payload/WebView2-LICENSE.txt"
    Add-Type -AssemblyName System.Drawing
    $original = [Drawing.Image]::FromFile((Resolve-Path 'public/icons/qori-512.png').Path)
    $icon = Join-Path $stage 'QoriFarma.ico'
    $writer = [IO.BinaryWriter]::new([IO.File]::Create($icon))
    try {
        $bitmap = [Drawing.Bitmap]::new($original, 256, 256)
        $stream = [IO.MemoryStream]::new()
        try {
            $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
            $png = $stream.ToArray()
        } finally { $stream.Dispose(); $bitmap.Dispose() }
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]1)
        $writer.Write([uint32]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([uint32]$png.Length)
        $writer.Write([uint32]22)
        $writer.Write([byte[]]$png)
    } finally { $writer.Dispose(); $original.Dispose() }

    Invoke-Checked $csc @('/nologo','/target:winexe','/platform:x64','/codepage:65001','/optimize+',"/win32icon:$icon", "/out:$payload/QoriFarma.exe", '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll',"/reference:$payload/Microsoft.Web.WebView2.Core.dll", "/reference:$payload/Microsoft.Web.WebView2.WinForms.dll", $appSource)
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::Open("$stage/payload.zip", [IO.Compression.ZipArchiveMode]::Create)
    try {
        Get-ChildItem -LiteralPath $payload -File -Recurse | ForEach-Object {
            $entryName = $_.FullName.Substring($payload.Length + 1).Replace('\','/')
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $entryName) | Out-Null
        }
    } finally { $zip.Dispose() }
    $installer = Join-Path $out 'Instalar-Qori-Farma.exe'
    Invoke-Checked $csc @('/nologo','/target:winexe','/platform:x64','/codepage:65001','/optimize+',"/win32icon:$icon","/out:$installer","/resource:$stage/payload.zip,QoriFarma.payload",'/reference:System.Windows.Forms.dll','/reference:System.IO.Compression.dll','/reference:System.IO.Compression.FileSystem.dll','/reference:Microsoft.CSharp.dll', $setupSource)
    $verify = Start-Process -FilePath $installer -ArgumentList '--verify' -WindowStyle Hidden -Wait -PassThru
    if ($verify.ExitCode -ne 0) { throw 'La verificación del instalador falló.' }
    Write-Output $installer
} finally {
    Pop-Location
}
