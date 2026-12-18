# 抽出 Antigravity transcript 內 generate_image 呼叫，配對結果（存檔路徑或錯誤），再對應盤點清冊雜湊
$b = "C:\Users\Joy\.gemini\antigravity\brain"
$inv = Import-Csv "d:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-01\inventory\asset-inventory.csv" -Encoding utf8
$byHash = @{}; foreach ($r in $inv) { if ($r.sha256_bytes) { $h=$r.sha256_bytes.ToLower(); if (-not $byHash[$h]) { $byHash[$h]=@() }; $byHash[$h]+=$r } }
$rows = @()
foreach ($t in Get-ChildItem $b -Recurse -File -Filter transcript_full.jsonl) {
  $conv = $t.FullName.Substring($b.Length + 1).Split('\')[0]
  $pending = New-Object System.Collections.Queue
  foreach ($line in Get-Content $t.FullName -Encoding utf8) {
    if ($line -notmatch 'generate_image|Generated image is saved at|image failed to generate') { continue }
    try { $o = $line | ConvertFrom-Json -Depth 50 } catch { continue }
    foreach ($tc in @($o.tool_calls)) { if ($tc.name -eq 'generate_image') { $pending.Enqueue(@{ o=$o; a=$tc.args }) } }
    if ($o.type -eq 'GENERIC' -and $pending.Count -gt 0 -and ("$($o.content)" -match 'Generated image is saved at (.+?\.(png|jpg|jpeg|webp))' -or "$($o.error)" -match 'image failed')) {
      $c = $pending.Dequeue(); $a = $c.a
      $out = if ("$($o.content)" -match 'Generated image is saved at (.+?\.(png|jpg|jpeg|webp))') { $Matches[1] } else { '' }
      $sha = ''; $hit = ''
      if ($out -and (Test-Path $out)) { $sha = (Get-FileHash $out -Algorithm SHA256).Hash.ToLower(); $hit = (($byHash[$sha]) | % { "$($_.scope):$($_.class):$($_.path)" }) -join ' || ' }
      $rows += [pscustomobject]@{
        conv=$conv; called_at=$c.o.created_at; planner_model=$c.o.model; image_name=$a.ImageName; aspect=$a.AspectRatio
        refs=($a.ImagePaths -join ' | '); prompt=$a.Prompt
        status= if ($out) { 'saved' } else { 'error' }; error= if ($out) { '' } else { "$($o.error)".Substring(0,[Math]::Min(160,"$($o.error)".Length)) }
        out_path=$out; out_exists= [bool]($out -and (Test-Path $out)); out_sha256=$sha; inventory_hit=$hit
      }
    }
  }
}
$rows | Export-Csv "D:\temp_claude\gemini-genimg.csv" -Encoding utf8
$ok = $rows | ? status -eq 'saved'
"配對 $($rows.Count)；成功 $($ok.Count)；失敗 $(($rows | ? status -eq 'error').Count)；輸出檔仍在 $(($ok | ? out_exists).Count)；輸出檔雜湊命中盤點清冊 $(($ok | ? inventory_hit).Count)"
"時間範圍：$(($rows | Sort called_at | Select -First 1).called_at) ～ $(($rows | Sort called_at | Select -Last 1).called_at)"
"生圖模型字樣："; Get-ChildItem $b -Recurse -File -Filter transcript_full.jsonl | Select-String -Pattern 'model [a-z0-9.\-]*image[a-z0-9.\-]*' -AllMatches | % { $_.Matches.Value } | Group-Object | Select Count,Name | ft -auto | Out-String
"命中明細："; $ok | ? inventory_hit | Select image_name, called_at, @{n='hit';e={$_.inventory_hit.Substring(0,[Math]::Min(140,$_.inventory_hit.Length))}} | ft -auto | Out-String -Width 260
