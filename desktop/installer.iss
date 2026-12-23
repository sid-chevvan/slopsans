; Builds the Slop Sans setup program. Run from the release workflow:
;   ISCC /DAppVersion=0.0.1 /DSourceDir=<folder with Slop Sans.exe, DLLs and editor\> desktop\installer.iss
#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\SlopSans"
#endif

[Setup]
AppId={{6F0B3E52-4C1A-4D8E-9B77-5A1E0C2D9A41}
AppName=Slop Sans
AppVersion={#AppVersion}
AppPublisher=Slop Sans contributors
AppPublisherURL=https://github.com/sid-chevvan/slopsans
DefaultDirName={localappdata}\Programs\Slop Sans
DefaultGroupName=Slop Sans
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
LicenseFile=..\LICENSE
OutputBaseFilename=SlopSans-Setup-v{#AppVersion}
SetupIconFile=Slop.ico
UninstallDisplayIcon={app}\Slop Sans.exe
Compression=lzma2/max
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Slop Sans"; Filename: "{app}\Slop Sans.exe"
Name: "{autodesktop}\Slop Sans"; Filename: "{app}\Slop Sans.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Slop Sans.exe"; Description: "Open Slop Sans"; Flags: nowait postinstall skipifsilent
