.DEFAULT_GOAL := dev
.PHONY: dev

dev:
	powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(CURDIR)\scripts\dev.ps1"
