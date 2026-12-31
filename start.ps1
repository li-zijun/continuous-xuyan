$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (!(Test-Path ".winvenv\Scripts\python.exe")) {
  py -3 -m venv .winvenv
  .\.winvenv\Scripts\python.exe -m pip install -r requirements.txt
}
.\.winvenv\Scripts\python.exe start.py
