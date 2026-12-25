<#
.SYNOPSIS
  Nycon Engineers - Enterprise Fullstack HTTP & REST API Server
.DESCRIPTION
  Native PowerShell HTTP/1.1 server supporting multi-page routing, static assets,
  customer inquiry dispatch & public ticket tracker, persistent fleet telemetry control,
  RBAC access passes/accounts, and security audit trail.
  Motto: "Service Before Self"
#>

param(
    [int]$Port = 5050,
    [string]$HostAddress = "127.0.0.1"
)

$ErrorActionPreference = "Continue"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

$DataDir    = Join-Path $ScriptDir "data"
if (-not (Test-Path $DataDir)) { New-Item -ItemType Directory -Path $DataDir -Force | Out-Null }

$DataFile   = Join-Path $DataDir "queries.json"
$AdminsFile = Join-Path $DataDir "admins.json"
$PassesFile = Join-Path $DataDir "access_passes.json"
$FleetFile  = Join-Path $DataDir "fleet.json"
$AuditFile  = Join-Path $DataDir "audit_log.json"

foreach ($f in @($DataFile, $AdminsFile, $PassesFile, $FleetFile, $AuditFile)) {
    if (-not (Test-Path $f)) { Set-Content -Path $f -Value "[]" -Encoding UTF8 }
}

$AdminUsername = "admin"
$AdminPassword = if ($env:NYCON_ADMIN_PASSWORD) { [string]$env:NYCON_ADMIN_PASSWORD } else { "" }

function Get-MimeType([string]$Path) {
    $ext = [System.IO.Path]::GetExtension($Path).ToLowerInvariant()
    switch ($ext) {
        ".html" { return "text/html; charset=utf-8" }
        ".htm"  { return "text/html; charset=utf-8" }
        ".css"  { return "text/css; charset=utf-8" }
        ".js"   { return "application/javascript; charset=utf-8" }
        ".json" { return "application/json; charset=utf-8" }
        ".svg"  { return "image/svg+xml" }
        ".png"  { return "image/png" }
        ".jpg"  { return "image/jpeg" }
        ".jpeg" { return "image/jpeg" }
        ".webp" { return "image/webp" }
        ".gif"  { return "image/gif" }
        ".ico"  { return "image/x-icon" }
        ".woff2" { return "font/woff2" }
        default { return "application/octet-stream" }
    }
}

function Read-JsonArray([string]$FilePath) {
    try {
        $raw = Get-Content -Path $FilePath -Raw -Encoding UTF8
        if ([string]::IsNullOrWhiteSpace($raw)) { return @() }
        $parsed = $raw | ConvertFrom-Json
        if ($null -eq $parsed) { return @() }
        return @($parsed)
    } catch { return @() }
}

function Save-JsonArray([string]$FilePath, $Items) {
    $arr = @($Items)
    if ($arr.Count -eq 0) {
        Set-Content -Path $FilePath -Value "[]" -Encoding UTF8
    } else {
        $json = ConvertTo-Json -InputObject $arr -Depth 10
        Set-Content -Path $FilePath -Value $json -Encoding UTF8
    }
}

function Add-AuditEntry([string]$Actor, [string]$Role, [string]$Category, [string]$Action, [string]$Target) {
    try {
        $logs = @(Read-JsonArray $AuditFile)
        $entry = [ordered]@{
            id        = "AUD-" + (Get-Random -Minimum 1000 -Maximum 9999)
            timestamp = [DateTime]::UtcNow.ToString("o")
            actor     = $Actor
            role      = $Role
            category  = $Category
            action    = $Action
            target    = $Target
        }
        $updated = @($entry) + $logs
        if ($updated.Count -gt 120) { $updated = $updated[0..119] }
        Save-JsonArray $AuditFile $updated
    } catch {}
}

function Parse-QueryString([string]$Qs) {
    $map = @{}
    if ([string]::IsNullOrWhiteSpace($Qs)) { return $map }
    foreach ($pair in ($Qs -split "&")) {
        $kv = $pair -split "=", 2
        if ($kv.Length -ge 1 -and -not [string]::IsNullOrEmpty($kv[0])) {
            $k = [System.Uri]::UnescapeDataString($kv[0]).ToLowerInvariant()
            $v = if ($kv.Length -gt 1) { [System.Uri]::UnescapeDataString($kv[1]) } else { "" }
            $map[$k] = $v
        }
    }
    return $map
}

function Get-AllPerms {
    return @("queries:view","queries:edit","queries:delete","queries:reply","telemetry:view","telemetry:control","access:manage","export:csv")
}

$ip = [System.Net.IPAddress]::Parse($HostAddress)
$listener = New-Object System.Net.Sockets.TcpListener($ip, $Port)

try {
    $listener.Start()
    Write-Host ""
    Write-Host "=================================================================" -ForegroundColor Cyan
    Write-Host "   NYCON ENGINEERS — ENTERPRISE FULLSTACK SERVER RUNNING" -ForegroundColor Yellow
    Write-Host "   Theme: Sunlit Coastal Architectural | Motto: Service Before Self" -ForegroundColor Cyan
    Write-Host "=================================================================" -ForegroundColor Cyan
    Write-Host "   Public Website : http://$HostAddress`:$Port/" -ForegroundColor Green
    Write-Host "   Quote Studio   : http://$HostAddress`:$Port/quote.html" -ForegroundColor Green
    Write-Host "   Hidden Admin   : http://$HostAddress`:$Port/admin.html" -ForegroundColor Magenta
    Write-Host "   Access Manager : http://$HostAddress`:$Port/access.html" -ForegroundColor DarkYellow
    Write-Host "   Document Root  : $ScriptDir" -ForegroundColor Gray
    Write-Host "=================================================================" -ForegroundColor Cyan
    Write-Host ""
} catch {
    Write-Error "Failed to start listener on $HostAddress`:$Port. Error: $_"
    exit 1
}

while ($true) {
    $client = $null
    try {
        $client = $listener.AcceptTcpClient()
        $stream = $client.GetStream()
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)

        $requestLine = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($requestLine)) {
            $client.Close()
            continue
        }

        $parts = $requestLine -split " "
        if ($parts.Length -lt 2) {
            $client.Close()
            continue
        }

        $method = $parts[0].ToUpperInvariant()
        $rawUrl = $parts[1]
        $urlParts = $rawUrl -split "\?", 2
        $path = $urlParts[0]
        $queryMap = if ($urlParts.Length -gt 1) { Parse-QueryString $urlParts[1] } else { @{} }

        $headers = @{}
        $contentLength = 0
        while ($true) {
            $headerLine = $reader.ReadLine()
            if ([string]::IsNullOrEmpty($headerLine)) { break }
            $hParts = $headerLine -split ":", 2
            if ($hParts.Length -eq 2) {
                $hName = $hParts[0].Trim().ToLowerInvariant()
                $hVal = $hParts[1].Trim()
                $headers[$hName] = $hVal
                if ($hName -eq "content-length") {
                    [int]::TryParse($hVal, [ref]$contentLength) | Out-Null
                }
            }
        }

        $body = ""
        if ($contentLength -gt 0) {
            $charBuffer = New-Object char[] $contentLength
            $totalRead = 0
            while ($totalRead -lt $contentLength) {
                $read = $reader.Read($charBuffer, $totalRead, ($contentLength - $totalRead))
                if ($read -le 0) { break }
                $totalRead += $read
            }
            $body = New-Object string($charBuffer, 0, $totalRead)
        }

        $statusCode = 200
        $statusText = "OK"
        $contentType = "text/html; charset=utf-8"
        $responseBytes = [byte[]]@()

        if ($method -eq "OPTIONS") {
            $corsHeaders = "HTTP/1.1 204 No Content`r`n" +
                           "Access-Control-Allow-Origin: *`r`n" +
                           "Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS`r`n" +
                           "Access-Control-Allow-Headers: Content-Type, Authorization, X-Admin-Token`r`n" +
                           "Content-Length: 0`r`n" +
                           "Connection: close`r`n`r`n"
            $bytes = [System.Text.Encoding]::ASCII.GetBytes($corsHeaders)
            $stream.Write($bytes, 0, $bytes.Length)
            $stream.Flush()
            $client.Close()
            continue
        }

        # Rewrite api.php?endpoint=... to /api/... for seamless dual-runtime parity
        if ($path -eq "/api.php" -or $path -eq "api.php") {
            if ($queryMap.ContainsKey("endpoint") -and -not [string]::IsNullOrEmpty($queryMap["endpoint"])) {
                $path = "/api/" + $queryMap["endpoint"].Trim("/")
            } else {
                $path = "/api/health"
            }
        }

        if ($path.StartsWith("/api/")) {
            $contentType = "application/json; charset=utf-8"

            # 1. Health Check
            if ($path -eq "/api/health") {
                $respObj = @{
                    status        = "online"
                    server        = "Nycon Engineers Enterprise Core 2026"
                    motto         = "Service Before Self"
                    timestamp     = [DateTime]::UtcNow.ToString("o")
                    activeQueries = (Read-JsonArray $DataFile).Count
                    activeAdmins  = (Read-JsonArray $AdminsFile).Count
                    activePasses  = (Read-JsonArray $PassesFile).Count
                    fleetUnits    = (Read-JsonArray $FleetFile).Count
                }
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
            }

            # 2. Admin Login
            elseif (($path -eq "/api/admin/login" -or $path -eq "/api/login") -and $method -eq "POST") {
                $creds = $body | ConvertFrom-Json
                $u = if ($creds.username) { [string]$creds.username.Trim() } else { "" }
                $p = if ($creds.password) { [string]$creds.password.Trim() } else { "" }

                $matchedAdmin = $null
                foreach ($a in (Read-JsonArray $AdminsFile)) {
                    if (($a.username -ieq $u -or $a.name -ieq $u) -and $a.password -eq $p) {
                        $matchedAdmin = $a
                        break
                    }
                }

                $isRoot = (-not [string]::IsNullOrEmpty($AdminPassword) -and $u -ieq $AdminUsername -and $p -eq $AdminPassword)

                if ($matchedAdmin -or $isRoot) {
                    $token   = "NYC_AUTH_" + [DateTime]::UtcNow.Ticks
                    $role    = if ($matchedAdmin) { $matchedAdmin.role } else { "Super Administrator" }
                    $name    = if ($matchedAdmin) { $matchedAdmin.name } else { "Nycon Master Administrator" }
                    $uname   = if ($matchedAdmin) { $matchedAdmin.username } else { "admin" }
                    $perms   = if ($matchedAdmin -and $matchedAdmin.permissions) { @($matchedAdmin.permissions) } else { Get-AllPerms }
                    $station = if ($matchedAdmin) { $matchedAdmin.station } else { "Nycon Central Core Matrix" }

                    Add-AuditEntry $name $role "SECURITY" "Authenticated into Admin Command Core" $uname

                    $respObj = @{
                        success     = $true
                        token       = $token
                        operator    = $name
                        username    = $uname
                        role        = $role
                        permissions = $perms
                        station     = $station
                        message     = "Nycon Admin authentication successful"
                    }
                } else {
                    $statusCode = 401
                    $statusText = "Unauthorized"
                    $respObj = @{ success = $false; message = "Access Denied: Invalid Admin ID or Password." }
                }
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
            }

            # 3. Safe RBAC Session Switch (for Access Manager "Test Session" without leaking passwords)
            elseif ($path -eq "/api/admins/switch" -and $method -eq "POST") {
                $req = $body | ConvertFrom-Json
                $targetUser = if ($req.username) { [string]$req.username.Trim().ToLowerInvariant() } else { "" }
                $matched = $null
                foreach ($a in (Read-JsonArray $AdminsFile)) {
                    if ($a.username.ToLowerInvariant() -eq $targetUser) {
                        $matched = $a
                        break
                    }
                }
                if ($matched) {
                    $perms = if ($matched.permissions) { @($matched.permissions) } else { Get-AllPerms }
                    Add-AuditEntry "Access Manager" "Super Administrator" "SECURITY" "Switched test session to account $($matched.username)" $matched.id
                    $respObj = @{
                        success     = $true
                        token       = "NYC_SWITCH_" + [DateTime]::UtcNow.Ticks
                        operator    = $matched.name
                        username    = $matched.username
                        role        = $matched.role
                        permissions = $perms
                        station     = $matched.station
                    }
                } else {
                    $statusCode = 404
                    $statusText = "Not Found"
                    $respObj = @{ success = $false; message = "Admin account not found." }
                }
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
            }

            # 4. Passkey Verification
            elseif ($path -eq "/api/passes/verify" -and $method -eq "POST") {
                $req = $body | ConvertFrom-Json
                $targetKey = if ($req.passkey) { [string]$req.passkey.Trim() } else { "" }
                $matchedPass = $null
                foreach ($pItem in (Read-JsonArray $PassesFile)) {
                    if ($pItem.passkey -eq $targetKey -or $pItem.id -eq $targetKey) {
                        $matchedPass = $pItem
                        break
                    }
                }

                if (-not $matchedPass) {
                    $statusCode = 404
                    $statusText = "Not Found"
                    $respObj = @{ success = $false; message = "Invalid Access Pass token." }
                } elseif ($matchedPass.status -eq "Revoked") {
                    $statusCode = 403
                    $statusText = "Forbidden"
                    $respObj = @{ success = $false; message = "This Access Pass has been revoked by an administrator." }
                } elseif ($matchedPass.expiresAt -and ([DateTime]::Parse($matchedPass.expiresAt) -lt [DateTime]::UtcNow)) {
                    $statusCode = 410
                    $statusText = "Gone"
                    $respObj = @{ success = $false; message = "This Access Pass has expired." }
                } else {
                    $token = "NYC_PASS_SESSION_" + [DateTime]::UtcNow.Ticks
                    Add-AuditEntry $matchedPass.name $matchedPass.role "SECURITY" "Authenticated via magic access pass $($matchedPass.id)" $matchedPass.id
                    $respObj = @{
                        success     = $true
                        token       = $token
                        pass        = $matchedPass
                        operator    = $matchedPass.name
                        role        = $matchedPass.role
                        permissions = @($matchedPass.permissions)
                        station     = "Delegated Terminal"
                    }
                }
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
            }

            # 5. Admins Directory API
            elseif ($path -eq "/api/admins") {
                $admins = @(Read-JsonArray $AdminsFile)
                if ($method -eq "GET") {
                    $rawJson = Get-Content -Path $AdminsFile -Raw -Encoding UTF8
                    if ([string]::IsNullOrWhiteSpace($rawJson)) { $rawJson = "[]" }
                    $maskedJson = $rawJson -replace '"password"\s*:\s*"[^"]*"', '"password": "••••••••"'
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes($maskedJson)
                }
                elseif ($method -eq "POST") {
                    try {
                        $newAdmin = $body | ConvertFrom-Json
                        $cleanUser = [string]$newAdmin.username.Trim().ToLowerInvariant()
                        $existing = $admins | Where-Object { $_.username.ToLowerInvariant() -eq $cleanUser }
                        if ($existing) {
                            $statusCode = 409
                            $statusText = "Conflict"
                            $respObj = @{ success = $false; message = "An account with this Admin ID already exists." }
                        } else {
                            $newId = "ADM-" + (Get-Random -Minimum 100 -Maximum 999)
                            $roleStr = if ($newAdmin.role) { [string]$newAdmin.role } else { "Dispatch & Triage Admin" }
                            $entry = [ordered]@{
                                id          = $newId
                                name        = if ($newAdmin.name) { [string]$newAdmin.name } else { "Admin " + $cleanUser }
                                username    = $cleanUser
                                password    = [string]$newAdmin.password
                                role        = $roleStr
                                permissions = if ($newAdmin.permissions) { @($newAdmin.permissions) } else { @("queries:view","queries:edit","queries:reply","telemetry:view") }
                                station     = if ($newAdmin.station) { [string]$newAdmin.station } else { "Regional Desk" }
                                createdAt   = [DateTime]::UtcNow.ToString("o")
                            }
                            Save-JsonArray $AdminsFile ($admins + @($entry))
                            Add-AuditEntry "Access Manager" "Super Administrator" "SECURITY" "Provisioned admin account '$cleanUser' ($roleStr)" $newId
                            $safeEntry = [ordered]@{
                                id = $entry.id; name = $entry.name; username = $entry.username
                                password = "••••••••"; role = $entry.role; permissions = $entry.permissions
                                station = $entry.station; createdAt = $entry.createdAt
                            }
                            $statusCode = 201
                            $statusText = "Created"
                            $respObj = @{ success = $true; admin = $safeEntry }
                        }
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                    }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
                }
                elseif ($method -eq "DELETE") {
                    try {
                        $req = $body | ConvertFrom-Json
                        $targetUser = [string]$req.username.Trim().ToLowerInvariant()
                        if ($targetUser -eq "admin") {
                            $statusCode = 403
                            $respObj = @{ success = $false; message = "Cannot delete primary root admin account." }
                        } else {
                            $filtered = @($admins | Where-Object { $_.username.ToLowerInvariant() -ne $targetUser })
                            Save-JsonArray $AdminsFile $filtered
                            Add-AuditEntry "Access Manager" "Super Administrator" "SECURITY" "Removed admin account '$targetUser'" $targetUser
                            $respObj = @{ success = $true; message = "Admin account deleted." }
                        }
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                    }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
                }
            }

            # 6. Access Passes API
            elseif ($path -eq "/api/passes") {
                $passes = @(Read-JsonArray $PassesFile)
                if ($method -eq "GET") {
                    $rawJson = Get-Content -Path $PassesFile -Raw -Encoding UTF8
                    if ([string]::IsNullOrWhiteSpace($rawJson)) { $rawJson = "[]" }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes($rawJson)
                }
                elseif ($method -eq "POST") {
                    try {
                        $pData = $body | ConvertFrom-Json
                        $randomSuffix = -join ((65..90) + (48..57) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
                        $newId = "PASS-" + (Get-Random -Minimum 1000 -Maximum 9999)
                        $newKey = "NYC-PASS-" + $randomSuffix + "-" + (Get-Random -Minimum 100 -Maximum 999)
                        $durationHours = if ($null -ne $pData.durationHours) { [int]$pData.durationHours } else { 24 }
                        $expDate = if ($durationHours -eq 0) {
                            [DateTime]::UtcNow.AddYears(5).ToString("o")
                        } else {
                            [DateTime]::UtcNow.AddHours($durationHours).ToString("o")
                        }
                        $roleStr = if ($pData.role) { [string]$pData.role } else { "Dispatch & Triage Admin" }
                        $entry = [ordered]@{
                            id          = $newId
                            passkey     = $newKey
                            name        = if ($pData.name) { [string]$pData.name } else { "Admin " + $randomSuffix }
                            role        = $roleStr
                            permissions = if ($pData.permissions) { @($pData.permissions) } else { @("queries:view","queries:edit","queries:reply","telemetry:view","export:csv") }
                            createdAt   = [DateTime]::UtcNow.ToString("o")
                            expiresAt   = $expDate
                            status      = "Active"
                            notes       = if ($pData.notes) { [string]$pData.notes } else { "Delegated access pass" }
                        }
                        Save-JsonArray $PassesFile (@($entry) + $passes)
                        Add-AuditEntry "Access Manager" "Super Administrator" "SECURITY" "Issued magic pass $newId for $($entry.name) ($roleStr)" $newId
                        $statusCode = 201
                        $statusText = "Created"
                        $respObj = @{ success = $true; pass = $entry }
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                    }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
                }
                elseif ($method -eq "PATCH" -or $method -eq "PUT") {
                    try {
                        $req = $body | ConvertFrom-Json
                        $targetId = [string]$req.id
                        $found = $false
                        $newStatus = ""
                        foreach ($pItem in $passes) {
                            if ($pItem.id -eq $targetId -or $pItem.passkey -eq $targetId) {
                                $pItem.status = if ($pItem.status -eq "Revoked") { "Active" } else { "Revoked" }
                                $newStatus = $pItem.status
                                $found = $true
                                break
                            }
                        }
                        if ($found) {
                            Save-JsonArray $PassesFile $passes
                            Add-AuditEntry "Access Manager" "Super Administrator" "SECURITY" "Changed pass $targetId status to $newStatus" $targetId
                            $respObj = @{ success = $true; status = $newStatus }
                        } else {
                            $statusCode = 404
                            $respObj = @{ success = $false; message = "Pass ID not found." }
                        }
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                    }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
                }
                elseif ($method -eq "DELETE") {
                    try {
                        $req = $body | ConvertFrom-Json
                        $targetId = [string]$req.id
                        $filtered = @($passes | Where-Object { $_.id -ne $targetId -and $_.passkey -ne $targetId })
                        Save-JsonArray $PassesFile $filtered
                        Add-AuditEntry "Access Manager" "Super Administrator" "SECURITY" "Deleted magic pass $targetId" $targetId
                        $respObj = @{ success = $true; message = "Access pass removed." }
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                    }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
                }
            }

            # 7. Public Client Ticket Tracker (redacts private contact details & internal notes)
            elseif ($path -eq "/api/queries/track") {
                $targetId = ""
                if ($queryMap.ContainsKey("id")) {
                    $targetId = $queryMap["id"].Trim().ToUpperInvariant()
                } elseif (-not [string]::IsNullOrWhiteSpace($body)) {
                    $req = $body | ConvertFrom-Json
                    if ($req.id) { $targetId = ([string]$req.id).Trim().ToUpperInvariant() }
                }

                $found = $null
                foreach ($q in (Read-JsonArray $DataFile)) {
                    if ($q.id -and $q.id.ToUpperInvariant() -eq $targetId) {
                        $found = $q
                        break
                    }
                }
                if ($found) {
                    $respObj = @{
                        success = $true
                        ticket = @{
                            id              = $found.id
                            timestamp       = $found.timestamp
                            company         = $found.company
                            buildingType    = $found.buildingType
                            elevatorType    = $found.elevatorType
                            serviceType     = $found.serviceType
                            floors          = $found.floors
                            capacity        = $found.capacity
                            speed           = $found.speed
                            urgency         = $found.urgency
                            estimatedBudget = $found.estimatedBudget
                            status          = $found.status
                            adminReply      = $found.operatorReply
                        }
                    }
                } else {
                    $statusCode = 404
                    $statusText = "Not Found"
                    $respObj = @{ success = $false; message = "No inquiry found matching ticket ID '$targetId'." }
                }
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
            }

            # 8. Elevator Customer Queries API
            elseif ($path -eq "/api/queries") {
                $allQueries = @(Read-JsonArray $DataFile)
                if ($method -eq "GET") {
                    $rawJson = Get-Content -Path $DataFile -Raw -Encoding UTF8
                    if ([string]::IsNullOrWhiteSpace($rawJson)) { $rawJson = "[]" }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes($rawJson)
                }
                elseif ($method -eq "POST") {
                    try {
                        $newQ = $body | ConvertFrom-Json
                        $newId = if ($newQ.id -and ([string]$newQ.id).StartsWith("NYC-")) { [string]$newQ.id } else { "NYC-" + (Get-Random -Minimum 10000 -Maximum 99999) }
                        $entry = [ordered]@{
                            id              = $newId
                            timestamp       = [DateTime]::UtcNow.ToString("o")
                            customerName    = if ($newQ.customerName) { [string]$newQ.customerName } else { "Anonymous Client" }
                            email           = if ($newQ.email) { [string]$newQ.email } else { "" }
                            phone           = if ($newQ.phone) { [string]$newQ.phone } else { "" }
                            company         = if ($newQ.company) { [string]$newQ.company } else { "Private Project" }
                            buildingType    = if ($newQ.buildingType) { [string]$newQ.buildingType } else { "Commercial" }
                            elevatorType    = if ($newQ.elevatorType) { [string]$newQ.elevatorType } else { "Nycon Ocean-X" }
                            floors          = if ($newQ.floors) { [int]$newQ.floors } else { 10 }
                            capacity        = if ($newQ.capacity) { [string]$newQ.capacity } else { "Standard Passenger" }
                            speed           = if ($newQ.speed) { [string]$newQ.speed } else { "2.5 m/s" }
                            urgency         = if ($newQ.urgency) { [string]$newQ.urgency } else { "Medium" }
                            serviceType     = if ($newQ.serviceType) { [string]$newQ.serviceType } else { "New Installation" }
                            estimatedBudget = if ($newQ.estimatedBudget) { [string]$newQ.estimatedBudget } else { "TBD" }
                            message         = if ($newQ.message) { [string]$newQ.message } else { "" }
                            status          = "New"
                            operatorNotes   = "Received via Nycon portal. Pending engineering assignment."
                            operatorReply   = ""
                        }
                        Save-JsonArray $DataFile (@($entry) + $allQueries)
                        Add-AuditEntry $entry.customerName "Client Submission" "INQUIRY" "Submitted $($entry.elevatorType) inquiry ($($entry.urgency))" $newId
                        $statusCode = 201
                        $statusText = "Created"
                        $respObj = @{ success = $true; message = "Query successfully submitted to Nycon Engineers Admin Desk"; query = $entry }
                        $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                        $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
                    }
                }
                elseif ($method -eq "PATCH" -or $method -eq "PUT") {
                    try {
                        $updateData = $body | ConvertFrom-Json
                        $targetId = $updateData.id
                        $found = $false
                        foreach ($q in $allQueries) {
                            if ($q.id -eq $targetId) {
                                if ($null -ne $updateData.status) { $q.status = [string]$updateData.status }
                                if ($null -ne $updateData.operatorNotes) { $q.operatorNotes = [string]$updateData.operatorNotes }
                                if ($null -ne $updateData.operatorReply) { $q.operatorReply = [string]$updateData.operatorReply }
                                $found = $true
                                break
                            }
                        }
                        if ($found) {
                            Save-JsonArray $DataFile $allQueries
                            $actorName = if ($updateData.actor) { [string]$updateData.actor } else { "Admin Desk" }
                            $actorRole = if ($updateData.actorRole) { [string]$updateData.actorRole } else { "Admin" }
                            Add-AuditEntry $actorName $actorRole "DISPATCH" "Updated ticket $targetId status to '$($updateData.status)'" $targetId
                            $respObj = @{ success = $true; message = "Query updated successfully" }
                        } else {
                            $statusCode = 404
                            $respObj = @{ success = $false; message = "Query ID not found" }
                        }
                        $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                        $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
                    }
                }
                elseif ($method -eq "DELETE") {
                    try {
                        $delData = $body | ConvertFrom-Json
                        $targetId = $delData.id
                        $updatedList = @($allQueries | Where-Object { $_.id -ne $targetId })
                        Save-JsonArray $DataFile $updatedList
                        Add-AuditEntry "Admin Desk" "Super Administrator" "DISPATCH" "Deleted inquiry ticket $targetId" $targetId
                        $respObj = @{ success = $true; message = "Query deleted successfully" }
                        $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                        $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
                    }
                }
            }

            # 9. Persistent Fleet Telemetry API
            elseif ($path -eq "/api/fleet") {
                $fleet = @(Read-JsonArray $FleetFile)
                if ($method -eq "GET") {
                    $rawJson = Get-Content -Path $FleetFile -Raw -Encoding UTF8
                    if ([string]::IsNullOrWhiteSpace($rawJson)) { $rawJson = "[]" }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes($rawJson)
                }
                elseif ($method -eq "PATCH" -or $method -eq "PUT") {
                    try {
                        $patch = $body | ConvertFrom-Json
                        $unitId = [string]$patch.id
                        $foundUnit = $null
                        foreach ($u in $fleet) {
                            if ($u.id -eq $unitId) {
                                if ($null -ne $patch.status) { $u.status = [string]$patch.status }
                                if ($null -ne $patch.safetyState) { $u.safetyState = [string]$patch.safetyState }
                                if ($null -ne $patch.alertFlag) { $u.alertFlag = [string]$patch.alertFlag }
                                if ($null -ne $patch.assignedTech) { $u.assignedTech = [string]$patch.assignedTech }
                                if ($null -ne $patch.techEta) { $u.techEta = [string]$patch.techEta }
                                if ($null -ne $patch.speed) { $u.speed = [double]$patch.speed }
                                if ($null -ne $patch.position) { $u.position = [string]$patch.position }
                                $foundUnit = $u
                                break
                            }
                        }
                        if ($foundUnit) {
                            Save-JsonArray $FleetFile $fleet
                            $actorName = if ($patch.actor) { [string]$patch.actor } else { "Fleet Engineer" }
                            $actorRole = if ($patch.actorRole) { [string]$patch.actorRole } else { "Telemetry Admin" }
                            $note = if ($patch.actionNote) { [string]$patch.actionNote } else { "Set $unitId status to $($foundUnit.status)" }
                            Add-AuditEntry $actorName $actorRole "TELEMETRY" $note $unitId
                            $respObj = @{ success = $true; unit = $foundUnit }
                        } else {
                            $statusCode = 404
                            $respObj = @{ success = $false; message = "Fleet unit not found" }
                        }
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                    }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Depth 5))
                }
            }

            # 10. Security & Operations Audit Log API
            elseif ($path -eq "/api/audit") {
                if ($method -eq "GET") {
                    $rawJson = Get-Content -Path $AuditFile -Raw -Encoding UTF8
                    if ([string]::IsNullOrWhiteSpace($rawJson)) { $rawJson = "[]" }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes($rawJson)
                }
                elseif ($method -eq "POST") {
                    try {
                        $ev = $body | ConvertFrom-Json
                        Add-AuditEntry ([string]$ev.actor) ([string]$ev.role) ([string]$ev.category) ([string]$ev.action) ([string]$ev.target)
                        $respObj = @{ success = $true }
                    } catch {
                        $statusCode = 400
                        $respObj = @{ success = $false; error = $_.Exception.Message }
                    }
                    $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
                }
            }

            # 11. Statistics API
            elseif ($path -eq "/api/stats") {
                $queries = @(Read-JsonArray $DataFile)
                $fleet = @(Read-JsonArray $FleetFile)
                $regenTotal = 0.0
                foreach ($u in $fleet) { if ($u.regenKwh) { $regenTotal += [double]$u.regenKwh } }
                $stats = @{
                    totalQueries           = $queries.Count
                    newQueries             = @($queries | Where-Object { $_.status -eq "New" }).Count
                    urgentQueries          = @($queries | Where-Object { $_.urgency -eq "Emergency" -or $_.urgency -eq "High" }).Count
                    quotedQueries          = @($queries | Where-Object { $_.status -eq "Quoted" }).Count
                    scheduledQueries       = @($queries | Where-Object { $_.status -eq "Scheduled" }).Count
                    fleetStatus            = "99.98% Operational"
                    activeTractionUnits    = 1420
                    activeHolds            = @($fleet | Where-Object { $_.status -eq "SERVICE HOLD" }).Count
                    regenKwhToday          = [Math]::Round($regenTotal, 1)
                    averageResponseMinutes = 4.2
                    activeAdmins           = (Read-JsonArray $AdminsFile).Count
                    activePasses           = (Read-JsonArray $PassesFile).Count
                }
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($stats | ConvertTo-Json))
            }
            else {
                $statusCode = 404
                $statusText = "Not Found"
                $respObj = @{ error = "API Endpoint Not Found"; path = $path }
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json))
            }
        }
        else {
            $cleanPath = $path.TrimStart("/").Replace("/", "\")
            if ([string]::IsNullOrWhiteSpace($cleanPath)) { $cleanPath = "index.html" }

            $localFilePath = Join-Path $ScriptDir $cleanPath
            if (-not (Test-Path $localFilePath) -and (Test-Path ($localFilePath + ".html"))) {
                $localFilePath = $localFilePath + ".html"
            }

            if (Test-Path $localFilePath -PathType Leaf) {
                $contentType = Get-MimeType $localFilePath
                $responseBytes = [System.IO.File]::ReadAllBytes($localFilePath)
            } else {
                $statusCode = 404
                $statusText = "Not Found"
                $notFoundHtml = @"
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>404 — Page Not Found | Nycon Engineers</title>
<style>
body{background:#f8fafd;color:#0a1628;font-family:'Plus Jakarta Sans',system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;padding:24px;}
.card{background:#fff;border:1px solid rgba(15,23,42,.08);border-radius:24px;padding:48px 40px;max-width:440px;box-shadow:0 20px 50px -15px rgba(10,22,40,.12);}
a{background:linear-gradient(135deg,#0284c7,#0d9488);color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;display:inline-block;margin-top:20px;font-weight:700;font-size:14px;}
</style>
</head>
<body>
<div class="card">
<div style="font-family:monospace;color:#0284c7;font-size:3rem;font-weight:800;">404</div>
<h2 style="margin:8px 0;">Floor Destination Not Found</h2>
<p style="color:#64748b;font-size:15px;">The requested page does not exist on Nycon Engineers.</p>
<a href="/">&larr; Return to Lobby</a>
</div>
</body>
</html>
"@
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes($notFoundHtml)
            }
        }

        $headerString = "HTTP/1.1 $statusCode $statusText`r`n" +
                        "Content-Type: $contentType`r`n" +
                        "Content-Length: $($responseBytes.Length)`r`n" +
                        "Access-Control-Allow-Origin: *`r`n" +
                        "Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS`r`n" +
                        "Access-Control-Allow-Headers: Content-Type, Authorization, X-Admin-Token`r`n" +
                        "Cache-Control: no-cache`r`n" +
                        "Connection: close`r`n`r`n"

        $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($headerString)
        $stream.Write($headerBytes, 0, $headerBytes.Length)
        if ($responseBytes.Length -gt 0) {
            $stream.Write($responseBytes, 0, $responseBytes.Length)
        }
        $stream.Flush()
        $client.Close()
    }
    catch {
        try { if ($client) { $client.Close() } } catch {}
    }
}
