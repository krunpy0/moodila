function ConvertTo-LoadtestBytes([string]$Value) {
    if ($Value -notmatch '^([0-9]+(?:\.[0-9]+)?)\s*(k|kb|kib|m|mb|mib|g|gb|gib)?$') { throw "Invalid memory size: $Value. Use e.g. 512m or 1g." }
    $number = [double]::Parse($Matches[1], [Globalization.CultureInfo]::InvariantCulture)
    $unit = if ($Matches[2]) { $Matches[2].ToLowerInvariant() } else { '' }
    $factor = switch -Regex ($unit) { '^k' { 1KB; break }; '^m' { 1MB; break }; '^g' { 1GB; break }; default { 1 } }
    return [long][math]::Floor($number * $factor)
}

function Get-LoadtestResources {
    param (
        [int]$AvailableCpus,
        [int]$Cpus = 1,
        [string]$Ram = '1g',
        [string]$Cpuset = '',
        [string]$ApiMem = '',
        [string]$DbMem = '',
        [string]$OsOverheadMem = '0',
        [double]$CpuFactor = 1.0,
        [double]$ApiCpuShare = 0.40,
        [double]$DefaultApiMemShare = 0.50,
        [switch]$ReserveGenerator
    )
    if ($Cpus -lt 1 -or $Cpus -gt $AvailableCpus) { throw 'Cpus must be a positive integer within the Docker CPU count.' }
    if ($CpuFactor -le 0 -or $CpuFactor -gt 1.0) { throw 'CpuFactor must be within (0, 1.0].' }
    if ($ApiCpuShare -le 0 -or $ApiCpuShare -ge 1.0) { throw 'ApiCpuShare must be within (0, 1.0).' }
    if ($DefaultApiMemShare -le 0 -or $DefaultApiMemShare -ge 1.0) { throw 'DefaultApiMemShare must be within (0, 1.0).' }
    if (-not $Cpuset) { $Cpuset = (0..($Cpus - 1)) -join ',' }
    if ($Cpuset -notmatch '^\d+(,\d+)*$') { throw 'Cpuset must contain comma-separated CPU indices, e.g. 0,1.' }
    $target = @($Cpuset.Split(',') | ForEach-Object { [int]$_ })
    if ($target.Count -ne $Cpus -or @($target | Select-Object -Unique).Count -ne $Cpus -or @($target | Where-Object { $_ -ge $AvailableCpus }).Count) { throw 'Cpuset must select exactly Cpus distinct, available CPUs.' }
    $generator = @((0..($AvailableCpus - 1)) | Where-Object { $_ -notin $target })
    if ($ReserveGenerator -and $generator.Count -eq 0) { throw 'Leave at least one Docker CPU for k6, outside the target CPU set.' }

    $budget = ConvertTo-LoadtestBytes $Ram
    $overhead = if ($OsOverheadMem -and $OsOverheadMem -ne '0') { ConvertTo-LoadtestBytes $OsOverheadMem } else { 0L }
    if ($overhead -lt 0 -or $budget - $overhead -lt 12MB) { throw 'OsOverheadMem leaves insufficient RAM for API and DB.' }
    $usableBudget = $budget - $overhead

    $api = if ($ApiMem) { ConvertTo-LoadtestBytes $ApiMem } else { 0L }
    $db = if ($DbMem) { ConvertTo-LoadtestBytes $DbMem } else { 0L }
    if (-not $ApiMem -and -not $DbMem) {
        $api = [long][math]::Round($usableBudget * $DefaultApiMemShare)
        $db = $usableBudget - $api
    }
    elseif (-not $ApiMem) { $api = $usableBudget - $db }
    elseif (-not $DbMem) { $db = $usableBudget - $api }
    if ($api -lt 6MB -or $db -lt 6MB -or $api + $db -gt $usableBudget) { throw 'API and DB each require at least 6 MiB; their sum must not exceed usable RAM (Ram - OsOverheadMem).' }

    # 10ms CFS period prevents 80ms+ artificial scheduler stalls from Docker's 100ms default period.
    $cpuPeriod = 10000L
    if ([math]::Abs($CpuFactor - 1.0) -lt 1e-9) {
        $apiQuota = [long]($cpuPeriod * $Cpus)
        $dbQuota = [long]($cpuPeriod * $Cpus)
        $effectiveCpus = [double]$Cpus
        $apiEffectiveCpus = [double]$Cpus
        $dbEffectiveCpus = [double]$Cpus
    } else {
        $totalQuota = [long][math]::Round($cpuPeriod * $Cpus * $CpuFactor)
        $apiQuota = [long][math]::Round($totalQuota * $ApiCpuShare)
        $dbQuota = $totalQuota - $apiQuota
        if ($apiQuota -lt 1000 -or $dbQuota -lt 1000) { throw 'CpuFactor * Cpus is too small: API and DB each require at least 0.10 effective CPU (1000 us CFS quota).' }
        $effectiveCpus = [math]::Round($totalQuota / [double]$cpuPeriod, 4)
        $apiEffectiveCpus = [math]::Round($apiQuota / [double]$cpuPeriod, 4)
        $dbEffectiveCpus = [math]::Round($dbQuota / [double]$cpuPeriod, 4)
    }

    [pscustomobject]@{
        Cpus = $Cpus; Cpuset = ($target -join ','); GeneratorCpuset = ($generator -join ',')
        CpuFactor = $CpuFactor; EffectiveCpus = $effectiveCpus
        ApiEffectiveCpus = $apiEffectiveCpus; DbEffectiveCpus = $dbEffectiveCpus
        CpuPeriod = $cpuPeriod; ApiCpuQuota = $apiQuota; DbCpuQuota = $dbQuota
        RamBytes = $budget; OsOverheadBytes = $overhead; UsableRamBytes = $usableBudget
        ApiBytes = $api; DbBytes = $db
    }
}
