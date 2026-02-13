<#
.SYNOPSIS
    Installs or uninstalls the "Open with Claude GUI" Windows Explorer context menu entry.

.DESCRIPTION
    This script adds (or removes) a context menu item to Windows Explorer that allows
    opening any folder in the Claude GUI web application. The menu item appears when:
      - Right-clicking on a folder (Directory\shell)
      - Right-clicking on the background inside a folder (Directory\Background\shell)

    The context menu entry opens the default browser at:
      http://localhost:<Port>/?cwd=<folder-path>

    Uses HKEY_CURRENT_USER, so no administrator privileges are required.

.PARAMETER Uninstall
    If specified, removes the context menu entries instead of installing them.

.PARAMETER Port
    The port number where Claude GUI is running. Default: 4300

.PARAMETER Label
    The text shown in the context menu. Default: "Open with Claude GUI"

.EXAMPLE
    .\Install-ContextMenu.ps1
    Installs the context menu with default settings (port 4300).

.EXAMPLE
    .\Install-ContextMenu.ps1 -Port 8080 -Label "Claude Agent"
    Installs with a custom port and label.

.EXAMPLE
    .\Install-ContextMenu.ps1 -Uninstall
    Removes the context menu entries.
#>

[CmdletBinding()]
param(
    [switch]$Uninstall,

    [ValidateRange(1, 65535)]
    [int]$Port = 4300,

    [ValidateNotNullOrEmpty()]
    [string]$Label = "Open with Claude GUI"
)

# ---------------------------------------------------------------------------
# Registry paths for both context menu locations:
# 1. Right-click on a folder in Explorer
# 2. Right-click on the background inside a folder
# ---------------------------------------------------------------------------
$registryPaths = @(
    "HKCU:\Software\Classes\Directory\shell\ClaudeGUI",
    "HKCU:\Software\Classes\Directory\Background\shell\ClaudeGUI"
)

# ---------------------------------------------------------------------------
# The command that runs when the menu item is clicked.
# %V is a Windows shell variable that expands to the selected folder path.
# "cmd /c start" opens the URL in the default browser.
# ---------------------------------------------------------------------------
$command = "cmd /c start `"`" `"http://localhost:${Port}/?cwd=%V`""

# Icon from shell32.dll - index 44 is a globe/web icon
$icon = "shell32.dll,44"

function Test-RegistryEntries {
    <#
    .SYNOPSIS
        Checks whether the context menu registry entries already exist.
    .OUTPUTS
        Returns $true if at least one entry exists, $false otherwise.
    #>
    foreach ($path in $registryPaths) {
        if (Test-Path $path) {
            return $true
        }
    }
    return $false
}

function Install-ContextMenu {
    <#
    .SYNOPSIS
        Creates the registry entries for the Explorer context menu.
    #>

    # Check if entries already exist and warn the user
    if (Test-RegistryEntries) {
        Write-Warning "Context menu entries already exist. They will be updated."
    }

    foreach ($path in $registryPaths) {
        $commandPath = Join-Path $path "command"

        try {
            # Create the shell key with the display label and icon
            if (-not (Test-Path $path)) {
                New-Item -Path $path -Force | Out-Null
            }
            Set-ItemProperty -Path $path -Name "(Default)" -Value $Label
            Set-ItemProperty -Path $path -Name "Icon" -Value $icon

            # Create the command subkey with the browser-open command
            if (-not (Test-Path $commandPath)) {
                New-Item -Path $commandPath -Force | Out-Null
            }
            Set-ItemProperty -Path $commandPath -Name "(Default)" -Value $command

            Write-Host "[OK] Created: $path" -ForegroundColor Green
        }
        catch {
            Write-Error "Failed to create registry entry at ${path}: $_"
            return
        }
    }

    Write-Host ""
    Write-Host "Context menu installed successfully!" -ForegroundColor Green
    Write-Host "  Label : $Label" -ForegroundColor Cyan
    Write-Host "  URL   : http://localhost:${Port}/?cwd=<folder>" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Right-click any folder (or folder background) in Explorer to use it."
}

function Uninstall-ContextMenu {
    <#
    .SYNOPSIS
        Removes the registry entries for the Explorer context menu.
    #>

    # Check if there is anything to remove
    if (-not (Test-RegistryEntries)) {
        Write-Host "No context menu entries found. Nothing to remove." -ForegroundColor Yellow
        return
    }

    foreach ($path in $registryPaths) {
        try {
            if (Test-Path $path) {
                # -Recurse removes the key and all its subkeys (including "command")
                Remove-Item -Path $path -Recurse -Force
                Write-Host "[OK] Removed: $path" -ForegroundColor Green
            }
            else {
                Write-Host "[--] Not found (already removed): $path" -ForegroundColor Yellow
            }
        }
        catch {
            Write-Error "Failed to remove registry entry at ${path}: $_"
            return
        }
    }

    Write-Host ""
    Write-Host "Context menu uninstalled successfully!" -ForegroundColor Green
}

# --- Main execution ---
if ($Uninstall) {
    Uninstall-ContextMenu
}
else {
    Install-ContextMenu
}
