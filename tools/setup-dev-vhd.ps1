# setup-dev-vhd.ps1 — 開発用VHDドライブの作成・マウント・自動マウント登録
# 右クリック「PowerShellで実行」→ UACを許可するだけで完了する（自己昇格つき）
# 冪等: 既に存在する場合は作成をスキップし、マウントと結果報告だけ行う

$ErrorActionPreference = "Stop"
$resultPath = "C:\vhd\setup-result.txt"
function Write-Result($status, $detail) {
    try {
        if (-not (Test-Path "C:\vhd")) { New-Item -ItemType Directory -Path "C:\vhd" -Force | Out-Null }
        "$status`n$detail" | Out-File -FilePath $resultPath -Encoding utf8 -Force
    } catch {}
}

# ----- 自己昇格 -----
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit
}

try {
    $vhdPath = "C:\vhd\dev-drive.vhdx"
    $sizeBytes = 16GB
    $label = "DEV"

    if (-not (Test-Path "C:\vhd")) { New-Item -ItemType Directory -Path "C:\vhd" -Force | Out-Null }

    # ----- 1. VHDX作成（可変拡張: 実使用量分だけ物理消費） -----
    if (-not (Test-Path $vhdPath)) {
        $createScript = "C:\vhd\create-vdisk.txt"
        "create vdisk file=`"$vhdPath`" maximum=16384 type=expandable" | Out-File -FilePath $createScript -Encoding ascii -Force
        diskpart /s $createScript | Out-Null
        Remove-Item $createScript -Force -ErrorAction SilentlyContinue
        if (-not (Test-Path $vhdPath)) { throw "VHDXの作成に失敗しました" }
    }

    # ----- 2. アタッチ（差分ディスク番号で確実に特定） -----
    $before = @(Get-Disk | Select-Object -ExpandProperty Number)
    $attachScript = "C:\vhd\attach-vdisk.txt"
    "select vdisk file=`"$vhdPath`"`nattach vdisk" | Out-File -FilePath $attachScript -Encoding ascii -Force
    diskpart /s $attachScript | Out-Null
    Start-Sleep -Seconds 2
    $after = @(Get-Disk | Select-Object -ExpandProperty Number)
    $newNums = $after | Where-Object { $before -notcontains $_ }
    if (-not $newNums) {
        # 既にアタッチ済みの場合: Msft Virtual Disk で探す
        $vd = Get-Disk | Where-Object { $_.FriendlyName -like "*Virtual Disk*" } | Select-Object -First 1
        if (-not $vd) { throw "アタッチしたVHDディスクを特定できませんでした" }
        $diskNum = $vd.Number
    } else {
        $diskNum = $newNums | Select-Object -First 1
    }

    # ----- 3. 初期化・パーティション・フォーマット（未初期化の時だけ） -----
    $disk = Get-Disk -Number $diskNum
    if ($disk.PartitionStyle -eq "RAW") {
        Initialize-Disk -Number $diskNum -PartitionStyle GPT -Confirm:$false
    }
    $part = Get-Partition -DiskNumber $diskNum -ErrorAction SilentlyContinue | Where-Object { $_.Type -eq "Basic" } | Select-Object -First 1
    if (-not $part) {
        # 空きレターを D,E,F,G... の順で選ぶ
        $used = (Get-Volume | Where-Object { $_.DriveLetter }).DriveLetter
        $letter = ("D","E","F","G","H","I","J","K" | Where-Object { $used -notcontains $_ } | Select-Object -First 1)
        if (-not $letter) { throw "空きドライブレターがありません" }
        $part = New-Partition -DiskNumber $diskNum -UseMaximumSize -DriveLetter $letter
        Format-Volume -DriveLetter $letter -FileSystem NTFS -NewFileSystemLabel $label -Confirm:$false | Out-Null
    } else {
        $letter = $part.DriveLetter
        if (-not $letter) {
            $used = (Get-Volume | Where-Object { $_.DriveLetter }).DriveLetter
            $letter = ("D","E","F","G","H","I","J","K" | Where-Object { $used -notcontains $_ } | Select-Object -First 1)
            $part | Add-PartitionAccessPath -AssignDriveLetter -ErrorAction SilentlyContinue
            $part = Get-Partition -DiskNumber $diskNum | Where-Object { $_.Type -eq "Basic" } | Select-Object -First 1
            $letter = $part.DriveLetter
        }
    }
    if (-not $letter) { throw "ドライブレターの割当に失敗しました" }

    # ----- 4. 起動時自動マウント（SYSTEMタスク・ログオン不要） -----
    "select vdisk file=`"$vhdPath`"`nattach vdisk" | Out-File -FilePath "C:\vhd\automount.txt" -Encoding ascii -Force
    schtasks /create /tn "MountDevVHD" /tr "diskpart /s C:\vhd\automount.txt" /sc onstart /ru SYSTEM /rl HIGHEST /f | Out-Null

    $freeGB = [math]::Round((Get-PSDrive -Name $letter).Free / 1GB, 2)
    Write-Result "OK" "letter=$letter freeGB=$freeGB vhd=$vhdPath"
    Write-Host "`n=== 完了: ${letter}: ドライブ ($label, 16GB可変) が使えます ===" -ForegroundColor Green
    Write-Host "自動マウントタスク MountDevVHD 登録済み — 再起動後も残ります"
} catch {
    Write-Result "ERROR" $_.Exception.Message
    Write-Host "`n=== エラー: $($_.Exception.Message) ===" -ForegroundColor Red
}
Write-Host "`nEnterキーで閉じます"
[void][System.Console]::ReadLine()
