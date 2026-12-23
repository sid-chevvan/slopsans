# Builds "Slop Sans.exe". Needs the .NET Framework 4 compiler that ships with Windows, and the WebView2 libraries
# (Microsoft.Web.WebView2.Core.dll, Microsoft.Web.WebView2.WinForms.dll, WebView2Loader.dll) in -Libs.
param([Parameter(Mandatory)][string]$Libs, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
New-Item -ItemType Directory -Force $Out | Out-Null
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /t:winexe /platform:x64 /optimize+ /codepage:65001 /win32manifest:app.manifest /win32icon:Slop.ico `
  "/r:$Libs\Microsoft.Web.WebView2.Core.dll" "/r:$Libs\Microsoft.Web.WebView2.WinForms.dll" /r:System.Web.Extensions.dll `
  "/out:$Out\Slop Sans.exe" Desktop.cs Files.cs Agent.cs
if ($LASTEXITCODE) { throw 'Compile failed' }
Copy-Item "$Libs\*.dll" $Out -Force
Copy-Item WebView2-LICENSE.txt, WebView2-NOTICE.txt $Out -Force
Pop-Location
