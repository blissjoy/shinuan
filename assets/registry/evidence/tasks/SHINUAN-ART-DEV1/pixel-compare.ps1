param([string]$a, [string]$b)
Add-Type -AssemblyName System.Drawing
$ia = [Drawing.Bitmap]::new($a); $ib = [Drawing.Bitmap]::new($b)
if ($ia.Width -ne $ib.Width -or $ia.Height -ne $ib.Height) { "尺寸不同 $($ia.Width)x$($ia.Height) vs $($ib.Width)x$($ib.Height)"; exit }
$max = 0; $diff = 0; $n = 0
for ($y = 0; $y -lt $ia.Height; $y += 4) { for ($x = 0; $x -lt $ia.Width; $x += 4) {
  $p = $ia.GetPixel($x, $y); $q = $ib.GetPixel($x, $y); $n++
  $d = [Math]::Max([Math]::Abs($p.R - $q.R), [Math]::Max([Math]::Abs($p.G - $q.G), [Math]::Abs($p.B - $q.B)))
  if ($d -gt 0) { $diff++ }; if ($d -gt $max) { $max = $d }
} }
$ia.Dispose(); $ib.Dispose()
"取樣 $n 點；不同 $diff；最大通道差 $max"
