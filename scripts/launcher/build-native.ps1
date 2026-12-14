param([Parameter(Mandatory=$true)][string]$Source, [Parameter(Mandatory=$true)][string]$Destination, [Parameter(Mandatory=$true)][string]$Sdk)
$ErrorActionPreference = 'Stop'
$compiler = New-Object System.CodeDom.Compiler.CompilerParameters
$compiler.GenerateExecutable = $true
$compiler.GenerateInMemory = $false
$compiler.OutputAssembly = $Destination
$compiler.CompilerOptions = '/target:winexe /optimize+ /platform:x64'
@('System.dll','System.Core.dll','System.Windows.Forms.dll','System.Drawing.dll','System.Net.Http.dll','System.Web.Extensions.dll','System.Security.dll', (Join-Path $Sdk 'lib/net462/Microsoft.Web.WebView2.Core.dll'), (Join-Path $Sdk 'lib/net462/Microsoft.Web.WebView2.WinForms.dll')) | ForEach-Object { [void]$compiler.ReferencedAssemblies.Add($_) }
$sources = Get-ChildItem -LiteralPath (Split-Path -Parent $Source) -Filter '*.cs' | ForEach-Object { $_.FullName }
$provider = New-Object Microsoft.CSharp.CSharpCodeProvider
$result = $provider.CompileAssemblyFromFile($compiler, [string[]]$sources)
if ($result.Errors.HasErrors) { throw ($result.Errors | Out-String) }
if (-not (Test-Path -LiteralPath $Destination)) { throw 'Launcher compiler did not produce an executable.' }
